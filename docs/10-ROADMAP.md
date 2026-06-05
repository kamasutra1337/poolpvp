# RIFTBORNE — Build Roadmap (7 Phases)

> World: **Aethel**, a sundered continent of floating shards left after **the Sundering**.
> Engine: **Unity 6 (6000.x)**, C#, URP, Addressables, ScriptableObjects, lightweight DI, Clean Architecture, SOLID.
> Multiplayer: **Photon Fusion** (authoritative, shared-with-host-authority).
> Platforms: Android + iOS, mobile-first, touch, 60 FPS target on mid devices.
> Resources: **Gold**, **Wood**; hero resource **Mana**; population cap via **Food**.
> Assemblies: `Riftborne.Core`, `Riftborne.Gameplay`, `Riftborne.Units`, `Riftborne.App`.
> Folder root: `Assets/Scripts/{Core,Gameplay,Units,App}`.

This roadmap sequences the seven dev phases. Each phase lists its **goal**, **concrete files/classes** (grouped by assembly), **key ScriptableObjects**, **dependencies**, **acceptance criteria**, and **rough effort** (one engineer-week ≈ 5 working days).

---

## Phase 1 — Core RTS Framework — **DONE** ✅

**Goal:** A controllable RTS sandbox: spawn units, select them, move them with touch, all on a clean DI/event backbone.

**Delivered (Riftborne.Core):** `DIContainer`, `IInstaller`, `EventBus`/`IEventBus`, `GameObjectPool<T>`/`IPool`, `UnitRegistry`, gameplay contracts (`IUnit`, `ICommand`, `ISelectable`).
**Delivered (Riftborne.Gameplay):** `RtsCameraController` (pan/pinch-zoom), `GestureInputService` (tap/drag/box recognizers), `SelectionService` (tap + box marquee), `MoveCommand`, `WorldRaycaster`.
**Delivered (Riftborne.Units):** `Unit` (MonoBehaviour), `UnitDefinition` SO, `SteeringMovement` (NavMesh + local avoidance), `UnitFactory`.
**Delivered (Riftborne.App):** `GameBootstrap`, `AppInstaller`.

**Done because:** units spawn via `UnitFactory`, tap/box-select works, right-tap/destination issues a `MoveCommand`, agents path via NavMesh at 60 FPS in the sandbox scene. **This phase is the contract surface every later phase builds on — do not refactor its public APIs without a migration note.**

---

## Phase 2 — Economy, Buildings & Production

**Goal:** A self-sustaining base loop — harvest **Gold/Wood**, respect a **Food** cap, construct buildings, and queue unit production.

**Riftborne.Core**
- `ResourceLedger` / `IResourceLedger` — per-player balances (Gold, Wood, Food used/cap), immutable mutation API (`TrySpend`, `Add`, returns new snapshot struct).
- `ResourceChangedEvent`, `PopulationCapChangedEvent` (EventBus payloads).
- `IProductionQueue`, `ICostProvider` contracts.

**Riftborne.Units**
- `Harvester` component (state machine: `Seek → Gather → Return → Deposit`).
- `ResourceNode` (Gold mine / Wood grove) with `amountRemaining`, depletion.
- `WorkerAssignmentService` — balances gatherers across nodes.

**Riftborne.Gameplay**
- `BuildingPlacementController` — drag-to-place with grid snap, valid/invalid ghost (touch-friendly).
- `Building` (MonoBehaviour), `BuildSite` (construction progress, HP ramp).
- `ProductionQueueComponent` — FIFO queue, per-item timer, rally point.
- `BuildCommand`, `TrainUnitCommand`, `SetRallyPointCommand`.
- `BuildMenuPresenter` — context build menu (radial/bottom-sheet, thumb-reach UI).

**Key ScriptableObjects**
- `BuildingDefinition` — `goldCost`, `woodCost`, `buildTimeSeconds`, `maxHp`, `foodProvided`, `producibleUnits[]`, `footprintSize`, `requiredTechTier`.
- `ResourceNodeDefinition` — `resourceType`, `totalAmount`, `gatherRatePerTrip`, `tripTimeSeconds`.
- `FactionEconomyProfile` — starting resources, gather modifiers per faction.

**Dependencies:** Phase 1 (DI, EventBus, pooling, `UnitFactory`, commands, selection).

**Acceptance criteria — done when:**
- A worker auto-harvests a node and Gold/Wood tick up in `ResourceLedger`.
- Placing a building consumes resources, blocks if unaffordable, and constructs over `buildTimeSeconds`.
- Training a unit deducts cost, respects Food cap (blocked at cap with UI feedback), and spawns at the rally point.
- All costs/timers come from ScriptableObjects — zero hardcoded numbers.

**Effort:** ~3 weeks.

---

## Phase 3 — Heroes, XP & Abilities

**Goal:** Recruitable heroes with the **STR/AGI/INT** model, levels **1–10**, a **6-slot inventory**, and **Active/Passive/Ultimate** abilities consuming **Mana**.

**Riftborne.Core**
- `IAbility`, `IStatusEffect`, `IDamageable` contracts.
- `ExperienceEvent`, `HeroLeveledEvent`, `AbilityCastEvent`.
- `CooldownTimer` utility (server-tick friendly).

**Riftborne.Units**
- `Hero : Unit` — `Strength`, `Agility`, `Intelligence`, `level`, `currentXp`, `manaCurrent/manaMax`.
- `HeroStats` (derived: HP from STR, attack from primary attribute, armor, mana-regen from INT).
- `ExperienceSystem` — grants XP on kills/objectives, applies level curve, fires `HeroLeveledEvent`.
- `AbilityRunner` — resolves cast: range/LoS check, Mana spend, cooldown, VFX hook, damage/heal application.
- `Inventory` (6 slots), `InventoryItem` runtime, `ItemEffectApplier`.
- `StatusEffectController` — buffs/DoTs/stuns with stacking rules.

**Riftborne.Gameplay**
- `AbilityInputController` — tap-ability then tap-target (mobile cast flow), self-cast and ground-target variants.
- `HeroHudPresenter` — portrait, level, XP bar, ability buttons w/ cooldown sweep + mana gate.
- `CastAbilityCommand`, `UseItemCommand`, `PickUpItemCommand`.

**Key ScriptableObjects**
- `HeroDefinition` — base STR/AGI/INT, per-level gains, primary attribute, `abilities[]`, faction, role tag.
- `AbilityDefinition` — `type` (Active/Passive/Ultimate), `manaCost`, `cooldownSeconds`, `levelScaling[]` (per-rank values), `castRange`, `targetingMode`, `vfxPrefabRef` (Addressable), `requiredHeroLevel`.
- `ItemDefinition` — stat modifiers, active effect (optional ability), stack rules, `goldValue`.
- `XpCurveDefinition` — XP-to-level table (levels 1→10), kill/objective XP values.

**Dependencies:** Phases 1–2 (units, commands, HUD surface, resource UI patterns, EventBus).

**Acceptance criteria — done when:**
- A hero gains XP from kills, levels 1→10 on the curve, and stat-ups apply.
- An active ability casts: checks range, spends Mana, starts cooldown, plays VFX, deals/heals.
- An ultimate is gated by `requiredHeroLevel`; passives apply continuously.
- Picking up and using items modifies stats; inventory enforces 6 slots.
- Ability values scale by rank via `levelScaling[]`.

**Effort:** ~4 weeks.

---

## Phase 4 — AI (Skirmish Opponent)

**Goal:** A competent single-base skirmish AI that economizes, builds, trains, and attacks — usable as both campaign filler and skirmish opponent.

**Riftborne.Core**
- `IAiBrain`, `IAiTask`, `IInfluenceMap` contracts.
- `AiBlackboard` — shared world snapshot (threat, resource state, army value).

**Riftborne.Gameplay (new folder `Gameplay/AI`)**
- `AiStrategicPlanner` — high-level goal selection (Boom / Tech / Attack / Defend) via utility scoring.
- `AiEconomyManager` — worker rebalancing, expansion timing, build-order execution.
- `AiProductionManager` — chooses what to train against the build order + counter-comp.
- `AiCombatManager` — army grouping, target priority, retreat threshold.
- `BehaviorTreeRunner` + node library (`Selector`, `Sequence`, `Decorator`, leaf tasks).
- `InfluenceMapService` — threat/opportunity grid for attack-move decisions (cheap, ticked at 4–8 Hz).
- `SquadController` — formation + group `AttackMoveCommand`.
- `AttackMoveCommand`, `RetreatCommand`, `RegroupCommand`.

**Key ScriptableObjects**
- `AiProfile` — difficulty, APM cap, aggression, expansion timing, scout frequency, build-order ref, per-faction comp preferences.
- `BuildOrderDefinition` — ordered build/train steps with supply/time triggers.
- `DifficultyPreset` — easy/medium/hard resource handicaps and reaction delays.

**Dependencies:** Phases 1–3 (commands, economy, production, heroes the AI can use).

**Acceptance criteria — done when:**
- The AI opens a base, harvests, follows a `BuildOrderDefinition`, and reaches a stable economy unassisted.
- It trains a sensible army, attack-moves using the influence map, and retreats below its threshold.
- It uses a hero (recruits, levels, casts) at medium+ difficulty.
- Difficulty presets produce measurably different challenge; AI sustains 60 FPS with no per-frame GC spikes (tasks ticked, not Update-spammed).

**Effort:** ~4 weeks.

---

## Phase 5 — Campaign & Mission Framework

**Goal:** A data-driven mission system — objectives, triggers, scripted events, win/lose conditions, and a faction-spanning campaign shell across the shards of Aethel.

**Riftborne.Core**
- `IObjective`, `ITrigger`, `IMissionEvent` contracts.
- `MissionState` (immutable snapshot), `ObjectiveCompletedEvent`, `MissionEndedEvent`.

**Riftborne.Gameplay (new folder `Gameplay/Campaign`)**
- `MissionDirector` — loads `MissionDefinition`, runs objective/trigger graph, evaluates win/lose.
- `TriggerSystem` — condition checks (area entered, timer, unit-count, resource-threshold, hero-survives).
- `ObjectiveTracker` + `ObjectivePresenter` (mobile objective panel, toasts).
- `ScriptedEventRunner` — spawn waves, reveal map, dialogue beats, camera moves.
- `DialoguePresenter` — lightweight VN-style overlay for between/in-mission story.
- `CampaignProgressService` — persists completed missions, unlocks, stars/score.

**Riftborne.App**
- `CampaignFlowController` — map-select → briefing → mission → debrief loop.
- `SaveSystem` (`ISaveStore`, JSON + Addressables-keyed payloads, cloud-ready).

**Key ScriptableObjects**
- `MissionDefinition` — sceneRef, faction, starting forces, `objectives[]`, `triggers[]`, `events[]`, win/lose conditions, par time, reward.
- `CampaignDefinition` — ordered mission list per faction, branching unlocks.
- `DialogueDefinition` — speaker, portrait, localized lines.
- `RewardDefinition` — unlocks, cosmetics, lore entries.

**Dependencies:** Phases 1–4 (full gameplay + AI to script encounters against).

**Acceptance criteria — done when:**
- A mission loads from `MissionDefinition` with objectives that complete and trigger follow-ups.
- Win/lose resolves correctly; debrief shows score/stars and persists via `SaveSystem`.
- Scripted waves/reveals/dialogue fire on triggers.
- A 3+ mission slice plays start-to-finish; progress survives app restart.

**Effort:** ~4 weeks.

---

## Phase 6 — Multiplayer (Photon Fusion)

**Goal:** Authoritative 1v1/2v2 skirmish over **Photon Fusion** (shared-with-host-authority), with deterministic-enough simulation, lag-tolerant input, and reconnect.

**Riftborne.Core**
- `INetworkRunnerProvider`, `INetCommand`, `ITickAligned` contracts.
- `NetworkEventRelay` — bridges Fusion RPCs/state to the local `EventBus`.

**Riftborne.Gameplay (new folder `Gameplay/Net`)**
- `FusionBootstrap` — `NetworkRunner` lifecycle, session create/join, region select.
- `NetworkUnit` (`NetworkBehaviour`) — `[Networked]` position/HP/state, client prediction + reconciliation.
- `NetworkResourceLedger` — server-authoritative balances.
- `CommandReplicationService` — serializes Phase-2/3/4 commands into Fusion input/RPCs.
- `MatchLifecycleController` — countdown, sync start, win/lose, surrender.
- `ReconnectService` — rejoin + state resync; `NetworkClock` for tick alignment.
- `LobbyPresenter` / `MatchmakingPresenter` (mobile lobby UI).

**Riftborne.App**
- `NetworkInstaller` — DI bindings for net services; swap local command bus for replicated bus.

**Key ScriptableObjects**
- `MultiplayerMapDefinition` — spawn points, symmetric resources, player count.
- `NetworkConfig` — tick rate, region list, input delay, interpolation window.
- `MatchRulesetDefinition` — mode, time limit, food cap, starting resources.

**Dependencies:** Phases 1–4 (commands/economy/units/AI as bot fill). Phase 5 patterns optional.

**Acceptance criteria — done when:**
- Two devices join a session, spawn symmetric bases, and play to a win/lose with consistent state.
- Commands replicate authoritatively; no resource/unit desync over a full match.
- A dropped client reconnects and resyncs.
- Playable at ~120–150 ms RTT without rubber-banding artifacts breaking control.

**Effort:** ~5 weeks.

---

## Phase 7 — Mobile Optimization & Release Hardening

**Goal:** Hit **60 FPS on mid-tier devices**, control battery/thermals, shrink load times and memory, and finalize Addressables delivery for store submission.

**Riftborne.Core**
- `PerformanceBudgetService` — frame-time/memory budgets, adaptive quality tiers.
- `ObjectPoolRegistry` audit — ensure all spawns (units, VFX, projectiles) pool through Phase-1 pooling.

**Riftborne.Gameplay**
- `LodManager` / `CullingController` — distance + screen-size culling, animator LODs.
- `VfxBudgetController` — caps concurrent VFX, downgrades on thermal pressure.
- `AdaptiveResolutionController` — URP dynamic resolution scaling tied to frame time.
- `InputLatencyProfiler` — verifies touch→command latency under load.

**Riftborne.App**
- `QualityTierInstaller` — device-tier detection (`SystemInfo`) → graphics/sim settings.
- `AddressablesBootstrap` — remote catalog, on-demand bundle loading, preload manifest.
- `ThermalMonitor` (iOS `ProcessInfo.thermalState` / Android equivalents) → throttle hooks.
- `BootTimeOptimizer` — async scene/addressable warmup, splash-time prewarm.

**Key ScriptableObjects**
- `QualityTierDefinition` — per-tier shadow/LOD/VFX/resolution/unit-cap settings.
- `AddressableGroupProfile` — bundle grouping, compression, remote/local split.
- `PerformanceBudgetDefinition` — target frame time, GC ceiling, draw-call budget per scene type.

**Dependencies:** Phases 1–6 (full game to profile against under real load).

**Acceptance criteria — done when:**
- Sustained 60 FPS on a defined mid-tier reference device in a 150+ unit battle; low tier holds 30 FPS.
- No per-frame GC allocations in the steady-state combat loop (verified in Profiler).
- Battery/thermal stays within target over a 20-minute session (no thermal-throttle stutter).
- Addressables deliver content on demand; cold-boot to main menu under target seconds; build passes iOS + Android store validation.

**Effort:** ~4 weeks.

---

## Sequencing Summary

| Phase | Title | Depends On | Effort | Status |
|------:|-------|-----------|:------:|:------:|
| 1 | Core RTS Framework | — | — | **DONE** |
| 2 | Economy / Buildings / Production | 1 | ~3 wk | Planned |
| 3 | Heroes / XP / Abilities | 1–2 | ~4 wk | Planned |
| 4 | AI Skirmish Opponent | 1–3 | ~4 wk | Planned |
| 5 | Campaign & Missions | 1–4 | ~4 wk | Planned |
| 6 | Multiplayer (Photon Fusion) | 1–4 | ~5 wk | Planned |
| 7 | Mobile Optimization | 1–6 | ~4 wk | Planned |

**Cross-cutting rules:** every tunable lives in a ScriptableObject; all spawns route through Phase-1 pooling; all cross-system communication goes through the `EventBus`; new services bind through an `IInstaller`; commands implement `ICommand` (and `INetCommand` from Phase 6). No public API in `Riftborne.Core` changes without a migration note, since all four assemblies depend on it.
