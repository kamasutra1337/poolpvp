# RIFTBORNE — Multiplayer & Netcode (Photon Fusion)

> Phase 6 blueprint. Online architecture for *Aethel*'s sundered shards. Targets Android + iOS, 60 FPS on mid devices, 1v1 and 2v2.

---

## 1. Authoritative Model: Host Authority over Shared

Photon Fusion offers two topologies. We select **Shared Mode with strict host authority** (a.k.a. "shared-with-host-authority"): all networked objects have `StateAuthority` on the host (Player 1 / lobby creator), and clients send **input + commands** that the host validates and applies. This is *not* pure Shared Mode where every client owns its own objects — that invites cheating and desync in an RTS.

### Why host-authoritative for an RTS

| Concern | Pure Shared (per-client authority) | Host Authority (chosen) |
|---|---|---|
| Cheat surface | Client owns its own units → trivial to fake gold, teleport | Single arbiter validates every command |
| Determinism | Hard — N writers to shared state | One writer for simulation truth |
| Resolving contested actions (two players grab the same node) | Race / last-write-wins | Host resolves deterministically |
| Mobile cost | Each client simulates + reconciles all | Clients mostly render + predict locally |
| Hosting cost | Free (P2P) | Free (P2P) — host is a player |

An RTS has **hundreds of units**, shared map objectives, and an economy that must be globally consistent. A single authority eliminates "who's right" disputes. We keep the **host as a player** (P2P relay via Photon Cloud) rather than a Dedicated Server in Phase 6 to control infrastructure cost; the `INetworkRunner` abstraction lets us promote to Fusion **Server Mode** (dedicated headless build) for Ranked later without rewriting gameplay — only `GameMode.Server` vs `GameMode.Shared` and the authority checks change.

> **Migration safety:** Because authority lives behind `Object.HasStateAuthority`, swapping to a dedicated server in Phase 6.5 means the server simply becomes the sole StateAuthority. Gameplay code is untouched.

---

## 2. Tick Rate & Simulation

Fusion runs a fixed **simulation tick** decoupled from render.

| Parameter | Value | Rationale |
|---|---|---|
| `Simulation Tick Rate` | **30 Hz** (33.3 ms) | RTS units don't need 60 Hz net-sim; halves bandwidth & battery vs 60 |
| Render rate | 60 FPS | Interpolation smooths 30 Hz state to 60 FPS visuals |
| `Input Send Rate` | 30 Hz | Matches sim; commands batched per tick |
| Interpolation | On (`NetworkTransform`, render-side) | Hides the 30 Hz step |
| Max prediction | ~8 ticks (~266 ms) | Caps rollback work on mobile |

State is sent via **delta compression + eventual consistency** on `[Networked]` properties; Fusion only transmits changed fields. We rely on **interpolation between authoritative snapshots** for movement rather than full client-side prediction of *other* players' units (predicting only the local player's command intent — see §5).

---

## 3. What Is Networked vs Client-Side

### Networked (replicated `[Networked]` state, host-authoritative)

| Entity | Networked fields | Notes |
|---|---|---|
| **Units** | `Position`, `Rotation` (via `NetworkTransform`), `Health`, `CurrentState` (enum: Idle/Move/Attack/Cast/Dead), `TargetRef` (`NetworkId`), `OwnerPlayer` (`PlayerRef`), `DefinitionId` (ushort) | See §8 layout |
| **Buildings** | `BuildProgress` (0–1), `Health`, `ProductionQueue` (`NetworkArray<ushort>`), `RallyPoint`, `OwnerPlayer` | Queue replicated so allies see it (2v2) |
| **Resources** | `Gold`, `Wood`, `Food`, `FoodCap` per `PlayerRef` | Held in `MatchState` networked object, **not** client wallets |
| **Heroes** | All unit fields **plus** `Level` (1–10), `XP`, `Mana`, `Str/Agi/Int`, `AbilityCooldowns` (`NetworkArray<float>`), `Inventory` (`NetworkArray<ushort>` ×6) | Host owns XP/level-ups |
| **Abilities** | Cast = networked **event/RPC** → host validates mana+cooldown → applies effect + spawns `NetworkObject` projectiles | VFX is local; *effect* is networked |
| **Match meta** | `MatchTick`, `Phase` (Lobby/Loading/Playing/Ended), `WinnerTeam` | On `MatchState` singleton |

### Client-side only (never networked — derived/cosmetic)

- **Selection** — each player selects locally; selection is UI, not simulation. Commands carry explicit `NetworkId` target lists, so selection never needs replication.
- **VFX, decals, hit sparks, ability particle systems, death ragdolls** — spawned from replicated `CurrentState`/events via the `EventBus`; pooled locally.
- **Camera, gestures, fog-of-war rendering, minimap, audio, damage numbers, UI tooltips.**
- **Animation blending** — driven by `CurrentState`, interpolated locally.

> **Rule:** if losing it on a reconnect changes the *game outcome*, it's networked; if it's only what *this* player sees/hears, it's local.

---

## 4. Input & Command Replication

Our local `CommandService` (Riftborne.Gameplay) already turns gestures → `ICommand` (e.g. `MoveCommand`, `AttackCommand`, `BuildCommand`, `CastAbilityCommand`, `ProduceUnitCommand`). Networking wraps this rather than replacing it.

### Two channels

1. **`NetworkInput` (per-tick, lightweight)** — camera-agnostic continuous intent. For RTS this is mostly empty; we use it for *latency-sensitive* micro only if needed. Most RTS commands are discrete, so:
2. **Command RPCs (`[Rpc(Sources=InputAuthority, Targets=StateAuthority)]`)** — discrete orders. The local `CommandService` serializes an `ICommand` into a compact struct and fires an RPC to the host.

```csharp
[Networked] public PlayerRef Owner { get; set; }

public enum NetCommandType : byte { Move, AttackMove, Attack, Build, Produce, CastAbility, Stop, SetRally }

public struct NetCommand : INetworkStruct {
    public NetCommandType Type;
    public NetworkId      TargetUnit;   // 0 if none
    public Vector2        TargetPos;    // world XZ, quantized
    public ushort         DataId;       // DefinitionId / AbilityId / BuildingId
    public byte           SelectionCount;
    [Networked, Capacity(12)]
    public NetworkArray<NetworkId> Selection => default; // up to 12 unit ids per order
}

[Rpc(RpcSources.InputAuthority, RpcTargets.StateAuthority, Channel = RpcChannel.Reliable)]
public void RPC_IssueCommand(NetCommand cmd) {
    // host-only: validate ownership, affordability, cooldowns, then apply
    NetworkCommandRouter.Apply(Object.InputAuthority, cmd);
}
```

### Local → Networked command flow

```
Gesture (tap/drag)
   → InputGestureService
   → CommandService.Build(ICommand)            [unchanged local code]
   → NetworkCommandAdapter.ToNetCommand()       [new: ICommand → NetCommand]
   → RPC_IssueCommand → HOST
   → NetworkCommandRouter validates (owner? gold? cooldown? valid target?)
        ├─ valid   → mutate [Networked] state (set TargetRef, CurrentState, spawn objects)
        └─ invalid → RPC_RejectCommand(reason) back to caller (UI "not enough Gold")
   → state delta replicates to all clients (incl. issuer) at 30 Hz
   → clients update Unit visuals from replicated state via OnChanged callbacks
```

`CommandService` stays the single funnel for *intent*; only the **execution** moves to the host. This preserves Clean Architecture: Gameplay produces `ICommand`, a thin `NetworkCommandAdapter` (App layer) bridges to the wire.

---

## 5. Lag Compensation & Reconciliation

RTS tolerates more latency than a shooter, so we keep it pragmatic:

- **Local command echo (responsiveness):** on issue, the client plays an immediate *cosmetic* acknowledgement — move marker, selection ring pulse, "queued" SFX — **without** moving the unit. The unit moves only when authoritative state arrives (≤1 RTT, typically 60–120 ms). This hides latency without prediction divergence.
- **Local prediction of own movement (optional, capped):** Fusion's predicted ticks let the local player's *own* units begin pathing immediately and **reconcile** if the host disagrees (e.g. blocked tile). Capped at 8 ticks; on mismatch the `NetworkTransform` snaps-then-interpolates so corrections aren't jarring.
- **Other players' units:** **never predicted** — pure interpolation between snapshots. An enemy unit a frame "behind" is invisible to the player and irrelevant to RTS feel.
- **Hit/ability resolution:** **no rewind**. Because the host is sole authority and targets are referenced by `NetworkId` (not screen ray), a cast resolves against host truth at apply-tick. No lag-comp rewind needed — RTS abilities target units/ground, not pixel-precise aim.
- **Resource & XP:** mutated only on host; clients render the replicated number. No local economy math that could drift.

This combination means **the simulation has exactly one source of truth and zero client-side authoritative math**, which is the core of desync prevention.

---

## 6. Desync Prevention

1. **Single writer:** only host has `StateAuthority`; clients never mutate `[Networked]` fields directly.
2. **ID-based references:** units/buildings/targets referenced by `NetworkId`, never by index or local object — survives spawn/despawn ordering differences.
3. **Definition-driven data:** units carry `DefinitionId` (ushort); both ends resolve stats from the same Addressable `UnitDefinition` SO catalog (content-hash pinned per match) → identical base stats.
4. **Deterministic resolution order:** commands processed in `(tick, PlayerRef, sequence)` order on the host.
5. **No `float` accumulation on clients** for gameplay; clients display, host computes.
6. **Match config hash check** at load: factions, map, build version, SO catalog hash exchanged in lobby; mismatch → kick before `Playing`.
7. **Periodic checksum (debug builds):** host hashes `Σ(unit healths + resources + tick)` every 100 ticks; clients compare → log divergence early in QA.

---

## 7. Matchmaking & Lobby Flow

### Modes

| Mode | Sizes | Matchmaking | Authority |
|---|---|---|---|
| **Quick Match** | 1v1, 2v2 | Photon `MatchMaking` random session by region + size + skill bucket | Host = first-joined |
| **Ranked** | 1v1, 2v2 | Skill (Glicko-2) ± expanding window; region-locked; map veto | Host = first-joined (server-mode for top brackets later) |
| **Custom** | 1v1, 2v2, vs AI | Named/coded private room (`SessionProperties`: code, map, factions, AI fill) | Host = room creator |

### Session properties (Photon `SessionInfo.Properties`)

```
mode: "quick"|"ranked"|"custom"
size: "1v1"|"2v2"
region: "eu"|"us"|"asia"
map: "shardspire" | ...
buildHash, catalogHash
skillBucket (quick/ranked)
```

### Lobby flow (1v1 & 2v2)

```
1. Player picks Mode + Size + Faction
2. Region ping test → pick lowest-latency region
3. Quick/Ranked: StartGame(GameMode.Shared) → JoinRandomOrCreate(props)
   Custom: CreateSession(code) or JoinSession(code)
4. LobbyRoom (Phase=Lobby):
     - slots filled (2 for 1v1, 4 for 2v2 with team A/B)
     - each player: Faction pick, Ready toggle (NetworkBool ReadyState)
     - host sees map, can kick (custom only)
     - exchange buildHash/catalogHash → reject mismatches
5. All Ready + slots full → host sets Phase=Loading
6. Clients load map + Addressables; report LoadDone (NetworkBool)
7. All LoadDone → host spawns starting Units/Town Center per player, Phase=Playing
8. Match runs; host evaluates win → Phase=Ended → results → Glicko update (Ranked)
```

For **2v2**, teams are assigned in `SessionProperties` (`teamA`, `teamB`); shared vision and ally production queues are networked so partners coordinate. Skill bucketing for 2v2 uses **average team Glicko**, with a widening tolerance after 30 s in queue.

---

## 8. NetworkBehaviour Layout — Unit

Maps onto existing `Riftborne.Units.Unit` (which keeps the local-facing API; networked state lives in a sibling `NetworkBehaviour`).

```csharp
[RequireComponent(typeof(NetworkObject))]
public sealed class NetworkUnit : NetworkBehaviour {

    // ---- Identity (set once on spawn, host-authoritative) ----
    [Networked] public PlayerRef Owner       { get; set; }
    [Networked] public byte      TeamId      { get; set; }
    [Networked] public ushort    DefinitionId{ get; set; } // → UnitDefinition SO

    // ---- Simulation state (host writes, clients read) ----
    [Networked] public float       Health        { get; set; }
    [Networked] public float       MaxHealth     { get; set; }
    [Networked] public UnitState   State         { get; set; } // Idle/Move/Attack/Cast/Dead
    [Networked] public NetworkId   TargetId      { get; set; }
    [Networked] public Vector3     Destination   { get; set; }
    [Networked] public TickTimer   AttackCooldown{ get; set; }

    // ---- Movement: render-interpolated transform ----
    [Networked] private Vector3 NetPosition { get; set; }
    [Networked] private float   NetYaw      { get; set; }
    // (NetworkTransform component handles interpolation)

    // ---- Change detection → drive local cosmetics ----
    private ChangeDetector _changes;

    public override void Spawned() {
        _changes = GetChangeDetector(ChangeDetector.Source.SnapshotFrom);
        var def = UnitRegistry.Resolve(DefinitionId); // Core.UnitRegistry, Addressables
        LocalView.Bind(def); // mesh, anim controller, faction tint — purely local
    }

    // Host-only simulation
    public override void FixedUpdateNetwork() {
        if (!Object.HasStateAuthority) return;
        switch (State) {
            case UnitState.Move:   StepMovement();  break; // NavMesh/steering on host
            case UnitState.Attack: TryAttack();     break; // respects AttackCooldown
            case UnitState.Cast:   /* ability tick */break;
        }
        if (Health <= 0 && State != UnitState.Dead) Die(); // sets Dead, schedules Despawn
    }

    // All clients: react to replicated changes (VFX/anim/audio — never gameplay)
    public override void Render() {
        foreach (var change in _changes.DetectChanges(this)) {
            switch (change) {
                case nameof(State):    LocalView.PlayStateAnim(State);     break;
                case nameof(Health):   LocalView.OnHealthChanged(Health);  break; // damage number, flash
                case nameof(TargetId): LocalView.FaceTargetVfx(TargetId);  break;
            }
        }
        LocalView.InterpolateTo(NetPosition, NetYaw); // smooth 30Hz → 60FPS
    }
}
```

`Hero` extends this with `[Networked] Level/XP/Mana/Str/Agi/Int`, `NetworkArray<float> AbilityCooldowns`, and `NetworkArray<ushort> Inventory[6]`, plus `RPC_IssueCommand`-routed `CastAbility` handled in `FixedUpdateNetwork` (validate mana/cooldown → apply effect → spawn networked projectile `NetworkObject`; VFX local).

---

## 9. Reconnect Handling

Mobile players drop constantly (background, network switch, calls). We treat reconnection as a first-class flow.

- **Grace window:** on disconnect, host marks the player `Disconnected` but **keeps their units/buildings/economy alive and host-controlled** (idle/hold) for **60 s** (1v1) / **90 s** (2v2). Match does **not** pause (avoids grief-stalling) but a non-blocking banner shows "Opponent reconnecting…".
- **AI caretaker (optional, ranked off):** in Custom/co-op, a stub AI can hold the disconnected player's base defensively during the grace window.
- **Rejoin:** client calls `StartGame` with the **same `SessionName` + cached `PlayerRef` token**; Fusion re-associates input authority. Host re-sends full `[Networked]` snapshot (Fusion does this automatically on join) → client rebuilds local views from `DefinitionId`s. **No local state to restore** — that's the payoff of host authority.
- **Selection/UI** rebuild from scratch locally (cheap, non-authoritative).
- **Timeout:** past the grace window → player marked `Forfeit`; in 1v1 the connected player wins; in 2v2 the team plays down a player (their forces switch to AI-hold or are removed per match setting). Ranked applies a leaver penalty to Glicko + a cooldown.
- **Host migration:** if the **host** drops, Fusion Shared Mode migrates `StateAuthority` to the next player by join order; `MatchState` and all `[Networked]` objects persist through migration. Brief (~1–2 s) freeze is acceptable. (Dedicated-server Ranked avoids this entirely.)

---

## 10. Bandwidth & Mobile Budget

| Item | Target |
|---|---|
| Sim tick rate | 30 Hz |
| Avg uplink (client) | < 20 kbit/s (commands are sparse, delta-compressed) |
| Avg downlink (mid game, ~120 units) | < 80 kbit/s with delta + interpolation |
| Area-of-interest culling | On — don't replicate fogged enemy units' fine state |
| Update suppression | Idle units (no state/pos change) cost ~0 (delta only) |

Area-of-interest + interpolation + 30 Hz keep us inside a mobile radio's comfort zone, protecting battery and thermals (Phase 7 ties netcode throttling to the thermal governor).

---

## 11. Component & Layer Mapping

| System | Assembly | Role |
|---|---|---|
| `NetworkRunnerProvider`, `NetworkCommandRouter` | Riftborne.App | Owns `NetworkRunner`, validates+applies commands (host) |
| `NetworkCommandAdapter` | Riftborne.App | `ICommand` ⇄ `NetCommand` |
| `CommandService`, gestures, selection | Riftborne.Gameplay | **Unchanged** — produces local intent |
| `NetworkUnit`, `NetworkBuilding`, `NetworkHero` | Riftborne.Units | `[Networked]` state + host sim |
| `MatchState`, `MatchStateMachine` | Riftborne.Core | Phase, resources, win condition, tick |
| `UnitRegistry`, `EventBus`, pooling | Riftborne.Core | Resolve `DefinitionId`; fan out replicated changes → local VFX |

**Net result:** one authority, ID-based references, definition-driven stats, and a thin adapter over the existing `CommandService`. Gameplay logic written for single-player in Phases 1–5 runs unmodified under the host; only *who executes it* changes.
