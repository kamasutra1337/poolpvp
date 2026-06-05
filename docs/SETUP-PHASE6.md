# Networking Seam — Phase 6 (Multiplayer foundation)

> **Honest scope:** Photon Fusion is a third-party SDK that is **not** in the Unity package
> registry and is not bundled here. So Phase 6 ships a **transport-agnostic networking seam**
> that compiles and is testable now via an in-process loopback, plus the architecture to drop a
> Fusion adapter in later. The full Fusion `NetworkBehaviour` layout, determinism, lag
> compensation, matchmaking, and reconnect (design doc `06-MULTIPLAYER-NETCODE.md`) are the
> integration work that requires importing the SDK.

## What's implemented (`Riftborne.Net`, compiles today)

```
relay.IssueMove(owner, unitIds, pos)
   → NetCommand (ID-referenced order, no object refs)
   → INetworkTransport.Send            (LoopbackTransport echoes locally; Fusion = RPC to host)
   → CommandReceived
   → NetworkService.OnCommandReceived   (applies only when IsHost — host authority)
   → NetworkCommandRouter.Apply         (validates ownership, resolves units by id)
   → CommandService.Issue(MoveCommand)  (the SAME local command path from Phase 1)
   → units move
```

- **`NetCommand`** — a serializable, **id-referenced** order (`Selection` = unit ids, never object
  refs), with `Move/Attack/Stop` builders. This is the key to desync-safety (design §6).
- **`INetworkTransport`** + **`LoopbackTransport`** — the swappable backend. Loopback echoes a sent
  command straight back so the whole relay→router path runs with no server.
- **`NetworkCommandRouter`** — host-side apply: reconstructs `MoveCommand`/`AttackCommand` and issues
  them through the existing `CommandService`, **validating `OwnerId == cmd.OwnerPlayer`** so a peer
  can only order its own units.
- **`NetworkCommandRelay`** — issuer-side: gameplay calls `IssueMove/IssueAttack/IssueStop`.
- **`NetworkService`** — wires it together; only the **host** applies (clients render replicated state).
- **`MatchSession`** (Lobby/Loading/Playing/Ended) + **`NetworkConfig`** (30 Hz, 1v1/2v2).

`CommandService` and all Phase 1–5 gameplay stay **unchanged** — only *who executes* the order moves
to the host, exactly as design §4/§11 prescribe.

## Wiring gameplay through the relay (the integration step)

Single-player keeps executing commands directly. When a match is active, route player intent through
the relay instead: in `WorldInteractionController.IssueMove`, build the selected unit **ids** and call
`relay.IssueMove(localPlayer, ids, point)` (resolve `NetworkCommandRelay` via the container) rather than
issuing a `MoveCommand` locally. The loopback then round-trips it through the host path. Gate this on
`NetworkService.Session.Phase == Playing` so offline play is untouched.

## Adding the Photon Fusion adapter (when the SDK is imported)

1. Import **Photon Fusion 2** (from the Photon site / Asset Store — not the Unity registry).
2. Add `FusionTransport : INetworkTransport` that owns a `NetworkRunner`:
   - `StartHost()` → `runner.StartGame(GameMode.Shared)` (host = first-joined, design §1).
   - `Send(NetCommand)` → `[Rpc(InputAuthority → StateAuthority)] RPC_IssueCommand(cmd)`; the host's
     RPC handler raises `CommandReceived` → the **same** `NetworkCommandRouter.Apply`.
3. Replace the binding: `c.RegisterSingleton<INetworkTransport, FusionTransport>();` in `NetInstaller`.
4. Add `NetworkUnit/NetworkBuilding/NetworkHero : NetworkBehaviour` siblings holding the `[Networked]`
   state (design §8); the local `Unit` keeps its API and reads replicated state via change detection.
5. A `DefinitionId` catalog (ushort → `UnitDefinition`/`BuildingDefinition`, content-hash pinned)
   enables `Produce/Build/CastAbility` net commands (currently logged as deferred in the router).

No gameplay code changes — only the transport binding and the addition of the `[Networked]` siblings.

## Deferred (documented next steps)

- Fusion `NetworkBehaviour` state layout, `NetworkTransform` interpolation, 30 Hz sim tick.
- Client prediction of own movement + reconciliation (capped 8 ticks); pure interpolation for others.
- `DefinitionId` catalog → `Produce/Build/CastAbility` replication.
- Matchmaking (Quick/Ranked/Custom), lobby ready-up + config/catalog hash check, 2v2 teams.
- Reconnect grace window + host migration.
- Determinism aids: ordered `(tick, player, sequence)` apply, periodic checksum (debug).
