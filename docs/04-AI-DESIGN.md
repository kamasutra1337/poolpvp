# RIFTBORNE — 04 · Single-Player RTS AI Design

> Phase 4 (AI) of the dev roadmap. Targets Android + iOS, Unity 6 (6000.x), URP, C#, 60 FPS on mid-tier devices.
> The AI plays the shattered shards of **Aethel** as any of the four factions (Valebright Accord, Ironmaw Clans, Hollow Court, Thornweald Covenant).

---

## 1. Design Pillars

1. **No raw cheating.** The AI issues the *same* commands the player can — move, attack, build, train, cast — through `ICommandService`. The only legal advantages are the **explicit, named handicaps** in §5 (resource trickle, vision, APM cap). A Hard AI must still walk units, scout, and lose to better play.
2. **Layered, not monolithic.** Strategy decides *what*, economy decides *can-we-afford-it*, the military layer decides *when/where to push*, and tactical micro decides *how each unit behaves this frame*. Each layer is replaceable and testable in isolation.
3. **Mobile-frugal.** Heavy reasoning is **time-sliced** across frames and runs on a fixed low cadence (2–5 Hz), never per-frame. The threat map is a coarse grid, not a per-cell flow field. Thermal/battery budget is a first-class constraint.
4. **Deterministic-friendly.** All layers read a single immutable `AiWorldSnapshot` per tick so behavior is reproducible for replays and Photon Fusion validation.

---

## 2. Layered Architecture

```
        ┌──────────────────────────────────────────────┐
        │  AiBrain  (one per AI player, MonoBehaviour)  │
        │  Tick() @ 4 Hz, time-sliced across frames     │
        └──────────────────────────────────────────────┘
                 │ reads
                 ▼
        ┌──────────────────────────────────────────────┐
        │  AiWorldSnapshot  (immutable, rebuilt @ 4 Hz) │
        │  econ, pop, known enemies, ThreatMap, bases   │
        └──────────────────────────────────────────────┘
                 │
   ┌─────────────┼───────────────┬─────────────────────┐
   ▼             ▼               ▼                     ▼
┌─────────┐ ┌──────────┐ ┌───────────────┐ ┌────────────────────┐
│Strategic│ │ Economy  │ │  Military /   │ │  Tactical Micro    │
│ Planner │ │ Manager  │ │ Wave Manager  │ │  (per-unit BT/UAI) │
└─────────┘ └──────────┘ └───────────────┘ └────────────────────┘
   build-order   gather    threat eval,        target select,
   selection,    balance,  army composition,   kiting, ability
   tech timing   expand    attack/defend,       usage, retreat
                           rally + waves
        │            │            │                     │
        └────────────┴─────┬──────┴─────────────────────┘
                           ▼
                ┌─────────────────────┐
                │  ICommandService    │  ← SAME API the player uses
                │  (Riftborne.Gameplay)│
                └─────────────────────┘
```

Namespacing follows the existing scaffold; AI lives in a new assembly **`Riftborne.AI`** depending on `Riftborne.Core`, `Riftborne.Gameplay`, and `Riftborne.Units`. Folder: `Assets/Scripts/AI/{Brain,Strategic,Economy,Military,Tactical,Data}`.

### 2.1 The four layers

| Layer | Class | Cadence | Responsibility |
|-------|-------|---------|----------------|
| Strategic | `StrategicPlanner` | 1 Hz | Pick & advance the active `BuildOrder`, choose tech path, decide expand-vs-tech-vs-army from a posture (Boom / Balanced / Rush). |
| Economy | `EconomyManager` | 2 Hz | Assign workers to Gold/Wood, keep Food (pop cap) ahead of demand, queue worker training, place resource buildings, manage Mana income buildings for heroes. |
| Military | `MilitaryManager` | 2 Hz | Read the `ThreatMap`, compose armies into `Squad`s, decide defend/harass/all-in, gather at rally, and launch **attack waves**. |
| Tactical | `UnitTacticalAgent` (BT + Utility) | per-unit, staggered | Move/attack/kite/focus-fire/retreat/use abilities for one unit or hero. |

---

## 3. The AI Tick (main loop)

`AiBrain.Tick()` is invoked from a fixed-step scheduler, not `Update()`. Layers are time-sliced: at most one *heavy* layer rebuilds per tick, the rest reuse last result. Per-unit tactical agents are round-robined so only ~N units re-decide each frame.

```csharp
// AiBrain.cs — invoked at 4 Hz by AiScheduler (decoupled from render frame)
public void Tick(float dt)
{
    _apm.Refill(dt);                       // APM token bucket (handicap, §5)
    _snapshot = _snapshotBuilder.Rebuild(_player);   // immutable world view

    // --- Heavy layers, one rebuild per tick, staggered by modulo ---
    switch (_tickIndex % 4)
    {
        case 0: _strategy.Evaluate(_snapshot);  break;   // 1 Hz effective
        case 2: _economy.Evaluate(_snapshot);   break;   // 2 Hz effective
        case 1:
        case 3: _military.Evaluate(_snapshot);  break;   // 2 Hz effective
    }

    // --- Drain pending intents into real commands, gated by APM budget ---
    var intents = _intentQueue.OrderByDescending(i => i.Priority);
    foreach (var intent in intents)
    {
        if (!_apm.TrySpend(intent.ApmCost)) break;       // out of "actions" this window
        DispatchToCommandService(intent);                // SAME player API
    }

    // --- Tactical micro: round-robin a slice of owned units ---
    int slice = _difficulty.MicroUnitsPerTick;           // e.g. Easy 4, Hard 32
    foreach (var unit in _microRing.Take(slice))
        unit.TacticalAgent.Tick(_snapshot, _apm);

    _tickIndex++;
}

void DispatchToCommandService(AiIntent intent)
{
    switch (intent.Kind)
    {
        case IntentKind.Train:  _commands.Enqueue(new TrainUnitCommand(intent.Building, intent.UnitDef)); break;
        case IntentKind.Build:  _commands.Enqueue(new PlaceBuildingCommand(intent.BuildingDef, intent.Cell)); break;
        case IntentKind.Move:   _commands.Enqueue(new MoveCommand(intent.Units, intent.Target)); break;
        case IntentKind.Attack: _commands.Enqueue(new AttackMoveCommand(intent.Units, intent.Target)); break;
        case IntentKind.Cast:   _commands.Enqueue(new CastAbilityCommand(intent.Hero, intent.AbilityId, intent.Target)); break;
        case IntentKind.Gather: _commands.Enqueue(new GatherCommand(intent.Units, intent.Resource)); break;
    }
}
```

`ICommandService.Enqueue` is the **identical** entry point the touch-input layer (`Riftborne.Gameplay/Input`) uses, so every AI action is validated, costed, and replicated through one code path. There is no private "AI-only" command.

---

## 4. Data Structures

### 4.1 `BuildOrderSO` (ScriptableObject)

Authored per faction × posture (e.g. *Valebright_Boom*, *Ironmaw_Rush*). The planner walks `steps` in order; each step has a trigger so the order self-paces against the economy instead of hard timers.

```csharp
[CreateAssetMenu(menuName = "Riftborne/AI/BuildOrder")]
public sealed class BuildOrderSO : ScriptableObject
{
    public FactionId Faction;
    public AiPosture Posture;            // Boom | Balanced | Rush
    public BuildStep[] Steps;
    public TechMilestone[] TechPath;     // tier-up targets, hero unlock timing
    public ArmyTemplate DefaultArmy;     // desired unit ratio for waves
}

[System.Serializable]
public struct BuildStep
{
    public BuildStepKind Kind;           // TrainWorker | Build | Train | Research | Expand | SetRally
    public ScriptableObject Target;      // UnitDefinition or BuildingDefinition
    public StepTrigger Trigger;          // OnSupply(8) | OnGold(150) | OnTime(45s) | OnPrevDone
    public int RepeatCount;              // e.g. train 4 archers
    public byte Priority;                // ties broken vs reactive intents
}
```

### 4.2 `ThreatMap` (coarse influence grid)

A flat `float[]` over a low-res grid (e.g. 64×64 cells covering the playable shard, ~8 m/cell). Two channels — **threat** (enemy combat power) and **value** (our economy/buildings) — plus a fog/known-age channel. Rebuilt incrementally; only cells touched by moved units are dirtied.

```csharp
public sealed class ThreatMap
{
    readonly float[] _enemyThreat;   // splat enemy DPS·HP, decays with age in fog
    readonly float[] _ownValue;      // workers, town hall, key tech buildings
    readonly byte[]  _lastSeenTick;  // fog confidence per cell

    public void Splat(int cell, float power, int radius);   // gaussian falloff
    public void DecayFog(int currentTick);                  // stale intel fades
    public float DangerAt(Vector3 world);                   // sample for retreat/path
    public int HottestEnemyCell();                          // attack target seed
    public int MostThreatenedOwnCell();                     // defense priority
}
```

The map seeds three decisions: **where to defend** (`MostThreatenedOwnCell`), **where to attack** (highest `value/threat` ratio enemy cell), and **where to route armies** (avoid cells above a danger threshold unless committing).

### 4.3 Target selection (utility scoring)

Per-unit focus-fire uses a small weighted utility, evaluated only over enemies inside the unit's engage radius (cheap):

```
score(target) =
    W_threat   * target.OutgoingDps
  + W_fragile  * (1 / max(1, target.CurrentHp))      // finish low-HP first
  + W_value    * RoleValue(target)                   // caster/healer/worker > tank
  + W_range    * (1 - dist / engageRadius)           // prefer reachable
  - W_armor    * EffectiveArmorVs(self, target)      // avoid hard counters
```

`RoleValue` ranks Hollow Court necromancers, Thornweald druids, Valebright clerics, and enemy heroes above frontline bodies, so the AI naturally snipes backline support — *not* by reading hidden data, only by scoring visible, in-range units.

### 4.4 `Squad` / `ArmyTemplate`

`MilitaryManager` groups units into `Squad`s with a `SquadState` (`Forming`, `Rallying`, `Engaging`, `Retreating`). `ArmyTemplate` defines a desired ratio (e.g. 4 melee : 3 ranged : 1 caster : 1 siege); the military layer files **reactive Train intents** when a squad is under-composed before it launches a wave.

---

## 5. Difficulty: Concrete Handicaps

Difficulty is **data**, not branched code — one `DifficultySettingsSO` per tier. Identical logic runs at all tiers; only these knobs change. This keeps Medium honest (no hidden cheats) and Hard fair (still reactive, just sharper).

| Knob | Easy | Medium | Hard |
|------|------|--------|------|
| **APM cap** (actions/min via token bucket) | 40 | 90 | 180 |
| **Resource bonus** (Gold/Wood trickle multiplier) | 0.90× | 1.00× | 1.15× |
| **Mana/Food handling** | manual lag | normal | proactive (pop cap never blocks) |
| **Scouting** | none — reacts only to seen-this-frame | periodic scout every ~90 s | active scout + remembers enemy comp |
| **Map/fog knowledge** | true fog, decays fast | true fog | true fog, slower intel decay |
| **Build-order aggression (posture mix)** | Boom only, late first attack (~6 min) | Balanced (~4 min) | Rush/all-in capable (~2:30) |
| **Micro quality** (`MicroUnitsPerTick`) | 4, no kiting/ability use | 16, basic focus-fire + retreat | 32, kiting + ability combos + ramp focus |
| **Reaction delay** (perception→intent) | 1.5–2.5 s | 0.6–1.0 s | 0.15–0.35 s |
| **Mistake rate** (drop/misorder an intent) | 25% | 8% | 0% |

```csharp
[CreateAssetMenu(menuName = "Riftborne/AI/Difficulty")]
public sealed class DifficultySettingsSO : ScriptableObject
{
    public int   ApmCap;                 // tokens/min for the APM bucket
    public float ResourceMultiplier;     // applied at gather-credit time, NOT minted free
    public ScoutPolicy Scouting;
    public AiPosture[] AllowedPostures;
    public Vector2 ReactionDelayRange;   // seconds, sampled per reactive intent
    public int   MicroUnitsPerTick;
    public float MistakeRate;            // 0..1 chance to drop a non-critical intent
    public bool  UseAbilities, UseKiting, ProactiveSupply;
}
```

**Why these are not cheats:** the resource multiplier is applied to *legitimately gathered* resources at credit time (the AI still builds and walks workers to nodes); it is never free-minted income with no workers. Vision obeys the same fog system as the player. The APM bucket *limits* the AI — its purpose is to make Easy feel human-slow, not to grant speed beyond what the engine allows the player.

---

## 6. Tactical Micro: Behavior Tree + Utility

Each combat unit owns a lightweight `UnitTacticalAgent`. The **behavior tree** handles discrete state flow; a **utility selector** picks among same-priority actions (which enemy to hit, whether to kite, which ability to fire). Workers and siege get trimmed trees.

```
Selector (root)
├─ Sequence: SurvivalCheck
│   ├─ Condition: HpBelow(retreatThreshold) OR DangerAt(self) > flee
│   └─ Action:    RetreatToward(safestOwnCell)        // uses ThreatMap
├─ Sequence: HeroAbilityWindow                        // heroes only, Hard
│   ├─ Condition: Mana >= cost AND goodTargetCluster()
│   └─ Action:    CastBestAbility()  // utility-ranked Active/Ultimate
├─ Sequence: Engage
│   ├─ Condition: EnemyInRange()
│   ├─ UtilitySelector:
│   │   ├─ KiteAndShoot   (ranged + UseKiting + enemy is melee)
│   │   └─ FocusFire      (target = argmax score(), §4.3)
└─ Action: AdvanceToRallyOrObjective()
```

Hero ability use is gated by Mana cost, cooldown, and level scaling (§ hero stat model). On Hard the agent recognizes **combo windows** — e.g. an Ironmaw stun → focus-fire, or a Hollow Court raise-dead after a trade — by scoring clustered enemies and queuing a `CastAbilityCommand` only when value clears a threshold. Easy never casts (its `UseAbilities=false`), making hero play a visible skill gap between tiers.

---

## 7. Mobile / Performance Budget

- **Tick rate:** 4 Hz brain; heavy layers staggered so at most one rebuilds per tick. Tactical micro round-robins `MicroUnitsPerTick`, so a 60-unit army never re-decides all at once.
- **Allocation discipline:** `AiWorldSnapshot`, `ThreatMap`, and intent lists are pooled via `Riftborne.Core` pooling — zero GC alloc in steady state, critical for mobile frame stability.
- **Burst/Jobs option:** `ThreatMap.Splat`/`DecayFog` and bulk target scoring are data-parallel `float[]` passes — schedulable as a Burst-compiled `IJobParallelFor` off the main thread when many AIs are active (skirmish/comp-stomp).
- **Scaling:** in 1v1 campaign, one `AiBrain`; in multi-AI skirmish, brains share a budget via `AiScheduler` so total AI cost stays inside a fixed per-frame time slice (target < 1.5 ms/frame for all AI on a mid device).
- **Thermal guard:** under sustained thermal pressure the scheduler can drop brain cadence to 2 Hz and halve `MicroUnitsPerTick`; behavior degrades gracefully rather than dropping frames.

---

## 8. Testing & Telemetry

- **Headless sims:** AI-vs-AI in a no-render fixed-step scene to measure win-rate symmetry per matchup and tune `BuildOrderSO` triggers.
- **Handicap audit:** log every `AiIntent` → `ICommandService` call; assert no command bypasses the player API and that gathered-vs-credited resources match the declared multiplier (catches accidental cheating).
- **Calibration target:** Easy loses to a new player; Medium goes ~50/50 with a casual; Hard requires competent macro + micro. Tracked via opt-in skirmish telemetry.
- **Determinism check:** same seed + snapshot stream must reproduce identical intent logs — a regression tripwire for AI changes and Fusion replay validation.
