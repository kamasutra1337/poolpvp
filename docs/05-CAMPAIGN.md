# RIFTBORNE — Campaign System (Phase 5)

> World: **Aethel**, the sundered continent. PvE single-player campaign. Engine: Unity 6 (URP, Addressables, ScriptableObjects). Architecture: `Riftborne.Core` (DI, EventBus, contracts), `Riftborne.Gameplay`, `Riftborne.Units`, `Riftborne.App`. Mobile-first, touch, 60 FPS target on mid devices.

This document defines the data-driven PvE campaign: ScriptableObject model, mission types, an event-driven objective/trigger system, the cutscene + dialogue layer, per-mission save, and a fully scripted 7-mission intro campaign for the **Valebright Accord**.

---

## 1. Goals & Constraints

- **Data-driven**: designers build missions in the Editor via ScriptableObjects + Addressable scene references. No mission logic baked into C# beyond reusable trigger/condition primitives.
- **Deterministic & save-safe**: objectives, triggers, and unlocks are serializable so a mission can be resumed mid-flight on mobile (calls drop, app suspends).
- **Mobile-first**: cutscenes are skippable, dialogue is touch-advance, no input-blocking longer than ~6 s without a Skip affordance. Timeline assets stream via Addressables and unload on mission exit.
- **Event-driven, zero polling**: objectives subscribe to `IEventBus` domain events (`UnitDiedEvent`, `BuildingDestroyedEvent`, `AreaEnteredEvent`, `TimerElapsedEvent`) rather than `Update()` scans.

---

## 2. ScriptableObject Data Model

All assets live under `Assets/Data/Campaign/` and are loaded as Addressables. Core types live in `Riftborne.Core` (contracts) with authoring SOs in a new `Riftborne.Campaign` assembly that references Core, Gameplay, and Units.

### 2.1 `CampaignDefinition`

```csharp
[CreateAssetMenu(menuName = "Riftborne/Campaign/Campaign")]
public sealed class CampaignDefinition : ScriptableObject
{
    public string CampaignId;            // "valebright_intro"
    public FactionId Faction;            // Valebright Accord
    public LocalizedString DisplayName;  // table key
    public LocalizedString Synopsis;
    public Sprite Banner;                // Addressable sprite
    public MissionDefinition[] Missions; // ordered chapter list
    public DifficultyCurve DifficultyCurve;
    public UnlockReward[] CompletionRewards; // unlock next campaign / hero
}
```

### 2.2 `MissionDefinition`

```csharp
[CreateAssetMenu(menuName = "Riftborne/Campaign/Mission")]
public sealed class MissionDefinition : ScriptableObject
{
    public string MissionId;               // "VB_M01_Watchfire"
    public int ChapterIndex;               // 1..7
    public AssetReference SceneRef;         // Addressable scene
    public MissionType Type;                // enum below
    public LocalizedString Title;
    public LocalizedString Briefing;

    [Header("Economy / Start State")]
    public StartingResources StartResources; // Gold, Wood, Food cap
    public StartingRoster StartingUnits;      // unit prefabs + counts + spawn anchors
    public HeroLoadout HeroLoadout;           // hero def, level, items, abilities unlocked

    [Header("Objectives")]
    public ObjectiveDefinition[] PrimaryObjectives; // all required to win
    public ObjectiveDefinition[] BonusObjectives;   // optional, grant rewards
    public LoseCondition[] LoseConditions;          // hero death, base lost, timer

    [Header("Scripting")]
    public TriggerDefinition[] Triggers;     // event -> action graph
    public CutsceneDefinition IntroCutscene;
    public CutsceneDefinition OutroCutscene;

    [Header("Tuning")]
    public AiProfileReference EnemyAiProfile;
    public DifficultyOverride[] DifficultyOverrides; // per-difficulty knobs
    public UnlockReward[] Rewards;
    public int ParTimeSeconds;               // for 3-star scoring
}
```

### 2.3 `ObjectiveDefinition`

```csharp
[CreateAssetMenu(menuName = "Riftborne/Campaign/Objective")]
public sealed class ObjectiveDefinition : ScriptableObject
{
    public string ObjectiveId;          // "destroy_blight_node"
    public LocalizedString Label;        // HUD tracker text
    public ObjectiveKind Kind;           // Destroy, Defend, Survive, Escort, Reach, Collect, Build
    public ConditionDefinition Condition; // composable predicate
    public bool IsHidden;                // revealed by a trigger mid-mission
    public bool OptionalBonus;
    public Sprite Marker;                // minimap / world ping
    public UnlockReward[] Reward;        // bonus objective payout
}
```

`ConditionDefinition` is a small composable predicate tree (`AllOf`, `AnyOf`, `Count`, `WithinTime`, `EntityAlive`, `AreaHeld`) evaluated by the `ObjectiveTracker` against event payloads — never per-frame.

### 2.4 Enums

```csharp
public enum MissionType   { DestroyEnemy, DefendBase, Survival, HeroEscort, Hybrid }
public enum ObjectiveKind { Destroy, Defend, Survive, Escort, Reach, Collect, Build }
public enum Difficulty    { Recruit, Veteran, Warlord }   // easy / normal / hard
```

---

## 3. Mission Types

| Type | Win Condition | Core Triggers | Mobile Pacing Note |
|------|---------------|---------------|--------------------|
| **DestroyEnemy** | All flagged enemy bases/HQ destroyed | `BuildingDestroyedEvent` filtered by `enemyHqTag` | Classic build-up; ~12–18 min |
| **DefendBase** | Keep a `ProtectedEntity` alive for N waves / T seconds | `WaveSpawnedEvent`, `EntityDamagedEvent`, `TimerElapsedEvent` | Pre-place defenses; waves telegraphed |
| **Survival** | Outlast `survivalSeconds` against escalating spawns | `TimerElapsedEvent` ticks at wave intervals | Hard cap on concurrent units for thermals |
| **HeroEscort** | Move escorted unit from A→B alive | `AreaEnteredEvent`, escorted `UnitDiedEvent` | Auto-path with player override; checkpoint saves |
| **Hybrid** | Composite (e.g., Defend then Destroy) | Phase trigger swaps active objective set | Phase transitions gated by cutscene beats |

The `MissionType` is primarily a **scoring/UI hint**; the actual win/lose logic is always expressed through `PrimaryObjectives` + `LoseConditions`, so designers can blend types via `Hybrid`.

---

## 4. Objective & Trigger System (Event-Driven)

### 4.1 Runtime flow

```
MissionRunner (Gameplay)
  ├─ loads MissionDefinition (Addressables)
  ├─ instantiates StartingRoster via UnitFactory (Riftborne.Units)
  ├─ registers ObjectiveTracker(s) -> subscribe to IEventBus
  ├─ registers TriggerMachine -> subscribe to IEventBus
  └─ raises MissionStartedEvent
```

- **`IEventBus`** (Core) is the single nervous system. Gameplay systems publish domain events; `ObjectiveTracker` and `TriggerMachine` are pure subscribers. No `Update()` polling for objective state.
- **`ObjectiveTracker`** owns one objective. On each relevant event it re-evaluates its `ConditionDefinition`, updates progress (`current/target`), and publishes `ObjectiveProgressEvent` / `ObjectiveCompletedEvent`. The HUD tracker widget subscribes to these.
- **`MissionRunner`** listens for all-primary-complete → `MissionVictoryEvent`; any `LoseCondition` met → `MissionDefeatEvent`.

### 4.2 Trigger model

A `TriggerDefinition` is an **event → conditions → actions** rule, authored as an SO graph:

```csharp
public sealed class TriggerDefinition : ScriptableObject
{
    public string TriggerId;
    public GameEventType On;            // UnitDied, AreaEntered, ObjectiveDone, TimerElapsed, Custom
    public ConditionDefinition Guard;   // optional predicate
    public TriggerAction[] Actions;     // ordered effects
    public bool OneShot = true;         // auto-unsubscribe after firing
}
```

`TriggerAction` is a polymorphic `[SerializeReference]` list. Shipping action set:

- `SpawnUnitsAction` (units, count, anchor, faction, AI order)
- `RevealObjectiveAction` / `CompleteObjectiveAction`
- `PlayCutsceneAction` (CutsceneDefinition ref)
- `ShowDialogueAction` (DialogueLine ref, queue)
- `GrantResourcesAction` (Gold/Wood/Food)
- `StartTimerAction` / `CancelTimerAction`
- `SetAiAggressionAction` (re-target enemy AI profile)
- `CameraFocusAction` (pan/zoom to anchor, then return)
- `UnlockBuildingAction` / `UnlockAbilityAction`
- `EndMissionAction` (force victory/defeat)

`TriggerMachine` resolves anchors via a scene-level `MissionMarkerRegistry` (named transforms) so triggers reference markers by string id, keeping SOs scene-agnostic.

### 4.3 Why event-driven matters on mobile

Polling N objectives × M units each frame would torch the frame budget and battery. Subscribing to coarse domain events means objective evaluation runs only on real state changes — typically a handful of evaluations per second even in heavy combat.

---

## 5. Cutscene System (Timeline + Dialogue)

### 5.1 Architecture

- Cutscenes use Unity **Timeline** (`PlayableDirector`) authored per mission, packaged as Addressables and **unloaded on mission exit**.
- A custom **`DialogueTrack`** (Timeline track + `DialoguePlayableAsset`) fires `DialogueLine` references at precise frames so VO, subtitles, and camera stay in sync.
- A `CinematicController` (Gameplay) owns the director, disables RTS input (`InputRouter.PushBlocker`), shows letterbox, and on finish restores camera + input and publishes `CutsceneFinishedEvent`.

```csharp
public sealed class CutsceneDefinition : ScriptableObject
{
    public string CutsceneId;
    public AssetReference TimelineRef;      // Addressable .playable
    public DialogueSequence Dialogue;       // ordered lines (fallback if no timeline)
    public bool Skippable = true;           // always true outside final beat
    public bool PauseSimulation = true;     // freeze RTS sim during cinematic
    public CameraShot[] Shots;              // virtual-camera anchors
}
```

### 5.2 Skippability & in-engine vs. screen cutscenes

- **In-engine cutscenes** (camera pans over the live battlefield, units act via `ScriptedOrderAction`) cost almost nothing — preferred for mobile.
- **Screen cutscenes** (full-screen illustrated panels + text) are used for chapter bookends; they are cheap PNG Addressables with a Ken-Burns pan.
- A persistent **Skip** button (top-right, 44 px touch target) calls `CinematicController.Skip()`, which fast-forwards the director to its end and applies all terminal trigger actions so game state is identical whether skipped or watched.

---

## 6. Dialogue Data Format

Dialogue is fully data-driven and localized via Unity Localization string tables.

```csharp
public sealed class DialogueSequence : ScriptableObject
{
    public string SequenceId;
    public DialogueLine[] Lines;
}

[Serializable]
public struct DialogueLine
{
    public string SpeakerId;          // "captain_aldric" -> portrait + name table
    public LocalizedString Text;       // localized body
    public AssetReference VoiceClip;   // optional Addressable audio
    public PortraitMood Mood;          // Neutral, Grim, Hopeful, Angry
    public float AutoAdvanceSeconds;   // 0 = wait for tap
    public DialoguePosition Anchor;    // BottomBar, LeftPortrait, RightPortrait
}
```

- **Speakers** resolve through a `SpeakerDatabase` SO mapping `SpeakerId` → name table key + portrait sprite set (per mood).
- **Advance model**: tap anywhere advances; `AutoAdvanceSeconds > 0` auto-advances for ambient barks. A small "next" chevron animates to signal tappability.
- **Localization**: all visible text is a `LocalizedString` key; no literals. VO clips are optional and language-suffixed Addressables.

Authoring example (asset values, not literals shipped to UI):

| SpeakerId | Mood | Anchor | Auto (s) | Text key |
|-----------|------|--------|----------|----------|
| `captain_aldric` | Grim | LeftPortrait | 0 | `vb.m01.aldric.01` |
| `scout_lira` | Neutral | RightPortrait | 3.5 | `vb.m01.lira.02` |

---

## 7. Save Data (Per-Mission & Campaign)

Two layers: **campaign meta-save** (persistent progress) and **mission snapshot** (resume an in-progress mission).

### 7.1 Campaign meta-save (`CampaignProgress`)

```csharp
[Serializable]
public sealed class CampaignProgress
{
    public string CampaignId;
    public int HighestUnlockedChapter;             // gates mission select
    public Dictionary<string, MissionRecord> Missions; // by MissionId
    public HashSet<string> UnlockedFactions;
    public HashSet<string> UnlockedHeroes;
    public HashSet<string> UnlockedBuildings;
    public Difficulty SelectedDifficulty;
}

[Serializable]
public sealed class MissionRecord
{
    public bool Completed;
    public int Stars;               // 1..3 (par time + bonus objectives + hero survival)
    public float BestTimeSeconds;
    public Difficulty ClearedOn;    // highest difficulty cleared
    public string[] BonusObjectivesCleared;
}
```

### 7.2 Mission snapshot (`MissionSaveState`)

Written on every checkpoint (mission start, objective complete, escort checkpoint, and on `OnApplicationPause`):

```csharp
[Serializable]
public sealed class MissionSaveState
{
    public string MissionId;
    public float ElapsedSeconds;
    public ResourceState Resources;            // Gold, Wood, Food used/cap
    public List<UnitSnapshot> Units;           // id, def, pos, hp, mana, orders
    public HeroSnapshot Hero;                  // level, xp, items[6], cooldowns
    public List<string> CompletedObjectiveIds;
    public List<string> FiredTriggerIds;       // prevents OneShot re-fire on resume
    public List<TimerSnapshot> ActiveTimers;
    public int RngSeed;                        // deterministic spawn continuity
}
```

### 7.3 Storage & integrity

- Serialized with `System.Text.Json` (or `Newtonsoft`) to `Application.persistentDataPath/saves/`, **per profile**.
- Versioned with `schemaVersion` for forward-migration; corrupt/incompatible saves fall back to campaign meta only (mission restarts cleanly).
- `FiredTriggerIds` is the key to safe resume: replaying a mission from snapshot must not re-fire OneShot spawns/cutscenes.
- Autosave is throttled (min 10 s between writes) and runs off the main thread where possible to avoid frame hitches.

---

## 8. Progress, Unlocks & Difficulty

- **Progress** lives entirely in `CampaignProgress.HighestUnlockedChapter`; completing mission N (any difficulty) unlocks N+1. Mission select reads this to lock/unlock chapter nodes on a hand-drawn Aethel shard map.
- **Unlocks** flow through `UnlockReward` (buildings, heroes, abilities, factions). On `MissionVictoryEvent`, `CampaignService` applies the mission's `Rewards` + any cleared `BonusObjectives` rewards into the meta-save, then publishes `UnlockGrantedEvent` for UI toasts.
- **Difficulty** is chosen at campaign start (`Recruit / Veteran / Warlord`) and stored in `SelectedDifficulty`. `DifficultyOverride[]` per mission scales: enemy unit count, AI aggression, starting resources, wave cadence, and lose-timer length. Replaying on a higher difficulty upgrades `MissionRecord.ClearedOn` and may re-grant **Warlord-only** rewards (cosmetic hero skins).
- **Stars (1–3)**: 1 = clear; +1 for clearing under `ParTimeSeconds`; +1 for all bonus objectives. Star totals gate a campaign-end reward.

---

## 9. Intro Campaign — **Valebright Accord: "Embers of the Watchfire"** (7 Missions)

Hero: **Captain Aldric Vane** (Strength-focused, levels 1→7 across the arc). Theme: a lone garrison rallies the Accord after a Sundering aftershock unleashes Hollow Court raiders and Ironmaw scavengers across the shards.

### Mission 1 — "The Watchfire" · *DefendBase / Tutorial*
- **Primary**: Keep the Signal Beacon alive; survive 3 raider waves (~6 min).
- **Bonus**: Lose no Footmen.
- **Beats**: Intro screen cutscene (the Sundering aftershock). Trigger-driven tutorial pings teach select → move → attack. Wave 3 introduces a mini-boss raider; on its death, outro: Aldric lights the watchfire calling for aid.
- **Unlocks**: Barracks, Footman.

### Mission 2 — "Across the Broken Span" · *HeroEscort*
- **Primary**: Escort the wounded Cleric convoy A→B over a collapsing shard bridge; convoy must survive.
- **Bonus**: Reach the chapel in under par time.
- **Beats**: `AreaEnteredEvent` checkpoints trigger ambushes (`SpawnUnitsAction`). Bridge segment collapses behind the player (`CameraFocusAction` + VFX) forcing forward motion. Escort checkpoints autosave.
- **Unlocks**: Cleric (Heal ability), Lumber Camp.

### Mission 3 — "Rebuild the Garrison" · *Hybrid (Build → Defend)*
- **Primary**: Establish a base (build Town Hall + 2 Towers), then repel a Hollow Court assault.
- **Bonus**: Reach 400 Gold reserve (economy tutorial).
- **Beats**: Full economy unlocked — Gold/Wood gathering, Food cap. Phase trigger: once Towers built, dialogue warns of incoming blight; assault spawns.
- **Unlocks**: Town Hall, Guard Tower, Worker, Food/economy systems.

### Mission 4 — "The Blight Spreads" · *DestroyEnemy*
- **Primary**: Destroy 2 Hollow Court Blight Nodes corrupting the shard.
- **Bonus**: Destroy the optional Necromancer camp.
- **Beats**: First real macro mission. Aldric reaches **Level 4**, unlocks his Active ability **Rallying Strike**. Blight terrain damages units standing in it (`AreaEffect`), teaching positioning.
- **Unlocks**: Knight, Aldric ability tier 2.

### Mission 5 — "Hold the Line" · *Survival*
- **Primary**: Survive 10 minutes against escalating Hollow Court + Ironmaw spawns.
- **Bonus**: Survive without losing a Tower.
- **Beats**: Escalation timer drives waves every 90 s via `TimerElapsedEvent`. Concurrent-unit cap enforced for thermals. Mid-mission reinforcement: a friendly Accord war-band arrives (`SpawnUnitsAction`, player faction) after a scripted beat.
- **Unlocks**: Siege Ballista, Cleric tier 2 (Sanctify).

### Mission 6 — "The Ironmaw Warcamp" · *DestroyEnemy (two-front)*
- **Primary**: Destroy the Ironmaw HQ and the Hollow Court necropolis (timed pressure from both).
- **Bonus**: Kill the Ironmaw Beastrider chieftain (mini-boss).
- **Beats**: Hardest macro test pre-finale. Dynamic AI aggression ramps via `SetAiAggressionAction` as bases fall. Aldric reaches **Level 6**.
- **Unlocks**: Aldric **Ultimate** (Aegis of Dawn), Catapult.

### Mission 7 — "Aegis of Dawn" · *Hybrid Finale (Defend → Destroy boss)*
- **Primary**: Survive the Hollow Court's final blight surge, then destroy the **Riftborne Wraith-Lord** boss.
- **Bonus**: Finish under par; keep Aldric above 50% HP through phase 2.
- **Beats**: Two-phase boss. Phase 1 defend the watchfire (callback to M1). Phase 2: boss spawns adds on HP thresholds (`EntityDamagedEvent` triggers). Non-skippable terminal cutscene on victory: Aethel's shards stabilize around the rekindled watchfire — campaign-complete reward unlocks the next faction campaign.
- **Unlocks**: Valebright campaign complete; Ironmaw Clans campaign + Aldric hero for skirmish.

### 9.1 Difficulty deltas (example: Mission 5)

| Knob | Recruit | Veteran | Warlord |
|------|---------|---------|---------|
| Survival time | 8 min | 10 min | 12 min |
| Wave interval | 110 s | 90 s | 70 s |
| Start Gold | 600 | 400 | 250 |
| Enemy count/wave | ×0.8 | ×1.0 | ×1.4 |
| Reinforcements | yes | yes | no |

---

## 10. Implementation Checklist (Phase 5)

- [ ] `Riftborne.Campaign` assembly (refs Core, Gameplay, Units).
- [ ] SOs: `CampaignDefinition`, `MissionDefinition`, `ObjectiveDefinition`, `TriggerDefinition`, `CutsceneDefinition`, `DialogueSequence`, `SpeakerDatabase`.
- [ ] `MissionRunner`, `ObjectiveTracker`, `TriggerMachine`, `MissionMarkerRegistry` (Gameplay).
- [ ] `CinematicController` + custom `DialogueTrack`/`DialoguePlayableAsset` (Timeline).
- [ ] `CampaignService` + `CampaignProgress`/`MissionSaveState` serialization with versioning.
- [ ] Mission-select shard map UI reading `HighestUnlockedChapter`.
- [ ] Authoring tools: inspector for trigger graphs; play-from-mission Editor mode.
- [ ] Build all 7 Valebright missions as Addressable scenes + data.
- [ ] Mobile QA: skip-safety (game state parity), pause/resume snapshot integrity, thermal soak on survival mission.
