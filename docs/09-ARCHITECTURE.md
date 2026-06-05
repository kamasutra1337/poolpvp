# RIFTBORNE — Technical Architecture

> World: **Aethel**, a sundered continent of floating shards after **the Sundering**.
> Engine: **Unity 6 (6000.x)**, C#, URP, Addressables, ScriptableObjects, lightweight DI, Photon Fusion.
> Platforms: **Android + iOS**, touch-first, 60 FPS target on mid-tier devices.

This document defines the runtime architecture, assembly boundaries, dependency-injection container, event flow, data model, pooling, and the full intended file map across all 7 development phases. It is the authoritative contract for how code is layered and how systems talk to each other.

---

## 1. Architectural Principles

RIFTBORNE follows **Clean Architecture** adapted for Unity: stable, abstract code sits at the center; volatile, framework-bound code sits at the edges. The **dependency rule** is absolute — source code dependencies point *inward only*. `Riftborne.Core` knows nothing about Unity scenes, Photon, or concrete units; the outer layers depend on it through interfaces.

We apply SOLID throughout:

- **S** — One reason to change per class (`SelectionService` selects; it does not move units).
- **O** — New units/abilities are added as ScriptableObject data + small strategy classes, not by editing core systems.
- **L** — Every `IUnit`, `ICommand`, `IAbility` implementation is substitutable.
- **I** — Narrow contracts (`ITickable`, `IInitializable`, `IInjectable`) over fat interfaces.
- **D** — MonoBehaviours depend on service **interfaces** resolved from the container, never on concrete singletons.

**Mobile-first constraints** shape every decision: no per-frame allocations on the hot path, pooled GameObjects, struct event payloads where possible, `ITickable` batching instead of dozens of independent `Update()` calls, and Addressables for memory-budgeted asset streaming.

---

## 2. Assembly Layers & Dependency Direction

Four Unity assembly definitions (`.asmdef`) enforce the dependency rule at compile time. An assembly can only reference assemblies listed in its `references` array; a forbidden `using` simply will not compile.

```
        ┌─────────────────────────────────────────────────────────┐
        │                     Riftborne.App                        │
        │   Bootstrap, GameInstaller, scene composition root       │
        │   (knows everything — wires the object graph)            │
        └───────────────┬───────────────────────┬─────────────────┘
                        │ references            │ references
                        ▼                       ▼
        ┌───────────────────────────┐   ┌───────────────────────────┐
        │     Riftborne.Gameplay    │   │      Riftborne.Units      │
        │  RTSCamera, Selection,    │──▶│  Unit, UnitDefinition SO, │
        │  GestureRouter, Commands, │   │  Movement, UnitFactory    │
        │  WorldRaycaster           │   │                           │
        └───────────────┬───────────┘   └───────────┬───────────────┘
                        │ references                │ references
                        ▼                           ▼
        ┌─────────────────────────────────────────────────────────┐
        │                     Riftborne.Core                       │
        │  DIContainer, IInstaller, IInjectable, IInitializable,   │
        │  ITickable, EventBus, ObjectPool<T>, contracts (IUnit,   │
        │  ICommand, IResourceModel...), UnitRegistry              │
        │              (depends on nothing internal)               │
        └─────────────────────────────────────────────────────────┘
```

**Dependency direction (inward only):**

| Assembly | May reference | Must NOT reference |
|----------|---------------|--------------------|
| `Riftborne.Core` | UnityEngine only | Gameplay, Units, App |
| `Riftborne.Units` | Core | Gameplay, App |
| `Riftborne.Gameplay` | Core, Units | App |
| `Riftborne.App` | Core, Units, Gameplay | — (composition root) |

`Riftborne.Core` is the **innermost stable layer** — pure C# + interfaces + minimal UnityEngine math/MonoBehaviour base types. `Riftborne.App` is the **outermost composition root**: the only place allowed to know every concrete type, because that is where the object graph is assembled.

---

## 3. Lightweight Dependency Injection

We use a hand-rolled, allocation-light container instead of a heavyweight framework — predictable on mobile, no reflection on the hot path after warmup.

### 3.1 Core contracts (`Riftborne.Core`)

```csharp
public interface IInstaller        { void InstallBindings(DIContainer c); }
public interface IInjectable       { void Inject(DIContainer c); }       // pull-style resolve
public interface IInitializable    { void Initialize(); }                // post-bind, ordered
public interface ITickable         { void Tick(float deltaTime); }       // batched game loop
public interface IFixedTickable    { void FixedTick(float fixedDelta); } // physics / movement
public interface ILateTickable     { void LateTick(float deltaTime); }   // camera follow
```

### 3.2 Container

`DIContainer` stores bindings in a `Dictionary<Type, object>` (singletons) and `Dictionary<Type, Func<object>>` (transient factories). Public surface:

```csharp
void Bind<TContract>(TContract instance);
void BindFactory<TContract>(Func<TContract> factory);
TContract Resolve<TContract>();
bool TryResolve<TContract>(out TContract instance);
void Inject(object target);   // calls IInjectable.Inject on MonoBehaviours
```

### 3.3 Lifecycle ownership

`Riftborne.App` owns a **kernel** that drives all lifecycle interfaces so individual MonoBehaviours do **not** each run `Update()`:

```
GameKernel (MonoBehaviour, App)
  ├─ Awake:   build DIContainer, run each IInstaller.InstallBindings
  ├─ Start:   resolve & order all IInitializable, call Initialize()
  ├─ Update:        foreach ITickable      → Tick(Time.deltaTime)
  ├─ FixedUpdate:   foreach IFixedTickable → FixedTick(Time.fixedDeltaTime)
  └─ LateUpdate:    foreach ILateTickable  → LateTick(Time.deltaTime)
```

This batching is a deliberate mobile optimization: one managed loop replaces N engine-managed `Update()` callbacks, eliminating per-component marshalling overhead.

### 3.4 How scene MonoBehaviours receive services

Scene objects placed in the editor cannot be constructor-injected. They implement `IInjectable` and are wired during composition:

```csharp
// In RTSCamera (Gameplay)
public sealed class RTSCamera : MonoBehaviour, IInjectable, ILateTickable
{
    private IGestureRouter _gestures;
    private IEventBus _bus;

    public void Inject(DIContainer c)
    {
        _gestures = c.Resolve<IGestureRouter>();
        _bus      = c.Resolve<IEventBus>();
    }
    public void LateTick(float dt) { /* pan / zoom follow */ }
}
```

The `SceneContext` component in `Riftborne.App` collects scene `IInjectable`s in `Awake`, then calls `container.Inject(target)` on each after bindings are installed.

---

## 4. EventBus — Signal Flow

`EventBus` (in `Riftborne.Core`) is a typed, synchronous publish/subscribe hub that decouples publishers from subscribers across assembly boundaries without direct references.

```csharp
public interface IEventBus
{
    void Subscribe<TSignal>(Action<TSignal> handler) where TSignal : struct;
    void Unsubscribe<TSignal>(Action<TSignal> handler) where TSignal : struct;
    void Publish<TSignal>(in TSignal signal) where TSignal : struct;
}
```

**Signals are `struct`** to avoid heap allocation on the hot path. Handlers are stored per-type in `Dictionary<Type, Delegate>`. Representative signal catalogue:

| Signal | Published by | Consumed by |
|--------|--------------|-------------|
| `UnitSelectedSignal` | `SelectionService` | HUD, command palette |
| `MoveCommandIssuedSignal` | `CommandDispatcher` | analytics, audio, AI |
| `ResourceChangedSignal` | `ResourceModel` | economy HUD |
| `UnitDamagedSignal` | combat resolver | floating-text, VFX, hero XP |
| `HeroLeveledSignal` | `HeroProgression` | ability UI, SFX |
| `BuildingPlacedSignal` | `BuildSystem` | NavMesh rebake, minimap |

Rule: gameplay systems **command** each other through `ICommand` objects (imperative); they **announce** facts through the `EventBus` (broadcast). UI and audio subscribe; they never poll.

---

## 5. ScriptableObject Data Model

All static, designer-authored data lives in ScriptableObjects, separating *data* from *behaviour* and enabling balance changes without recompiling.

### 5.1 `UnitDefinition` (`Riftborne.Units`)

```csharp
[CreateAssetMenu(menuName = "Riftborne/Unit Definition")]
public sealed class UnitDefinition : ScriptableObject
{
    public string Id;                 // "valebright_knight"
    public Faction Faction;           // Valebright / Ironmaw / Hollow / Thornweald
    public AssetReferenceGameObject Prefab;   // Addressables handle
    [Header("Economy")] public int GoldCost; public int WoodCost; public int FoodCost;
    public float TrainTimeSeconds;
    [Header("Combat")] public int MaxHealth; public int AttackDamage;
    public float AttackRange; public float AttackCooldown; public ArmorType Armor;
    [Header("Movement")] public float MoveSpeed; public float TurnSpeed; public float AgentRadius;
    [Header("Vision")] public float SightRange;
    public AbilityDefinition[] Abilities;
}
```

### 5.2 Other SO assets

| ScriptableObject | Fields (abridged) |
|------------------|-------------------|
| `HeroDefinition` | `Strength`, `Agility`, `Intelligence` (base + per-level), `BaseMana`, `XpCurve`, `AbilityDefinition[]` (Active/Passive/Ultimate) |
| `AbilityDefinition` | `AbilityType`, `Cooldown`, `ManaCost`, `LevelScaling[]`, `VfxReference`, `CastRange` |
| `BuildingDefinition` | `GoldCost`, `WoodCost`, `BuildTimeSeconds`, `Produces[]`, `FoodProvided`, `Footprint` |
| `FactionDefinition` | `Faction`, `UnitDefinition[]`, `BuildingDefinition[]`, `TechTree`, `ThemeColor` |
| `ItemDefinition` | inventory item, stat modifiers, 6-slot compatible |

The `UnitRegistry` (Core) indexes all `UnitDefinition`s by `Id` at boot so factories and the AI can look them up by string without scene references.

---

## 6. Object Pooling

`ObjectPool<T>` (`Riftborne.Core`) recycles GameObjects to avoid GC spikes — critical for projectiles, hit VFX, floating damage text, and short-lived units.

```csharp
public sealed class ObjectPool<T> where T : Component
{
    public ObjectPool(T prefab, int prewarm, Transform root);
    public T Get();                 // activates, resets, returns
    public void Release(T item);    // deactivates, returns to free list
}
```

- **Prewarm** at scene load (e.g. 64 projectiles, 32 VFX) so first combat frame never instantiates.
- Pooled objects implement `IPoolable { void OnSpawned(); void OnDespawned(); }` for state reset.
- `UnitFactory` (`Riftborne.Units`) draws unit instances from per-`UnitDefinition` pools, loading prefabs via Addressables `AssetReference`.

---

## 7. Request Flow Example — Tap → Move

End-to-end path of a player tapping the ground to move a selected unit. Demonstrates how the layers cooperate without any inner layer knowing the outer ones.

```
 [1] Touch (Unity Input System)
        │  Touchscreen.current.primaryTouch
        ▼
 [2] GestureRouter  (Gameplay)            ── classifies tap vs drag vs pinch
        │  raises Tap(screenPos)
        ▼
 [3] WorldRaycaster (Gameplay)            ── Physics.Raycast camera→ground
        │  returns world hit + hit type (ground / enemy / ally)
        ▼
 [4] InputInterpreter (Gameplay)          ── context: selection + hit type
        │  if selection non-empty && hit==ground → new MoveCommand
        ▼
 [5] CommandDispatcher (Gameplay)         ── validates, enqueues ICommand
        │  command.Execute() on each selected IUnit
        ▼
 [6] MovementController (Units)           ── sets NavMeshAgent.destination
        │  steering blends agent + local avoidance
        ▼
 [7] EventBus.Publish(MoveCommandIssued)  ── audio cue, AI awareness, analytics
```

Note that step [6] (`Riftborne.Units`) is reached through the `IUnit`/`ICommand` contracts defined in `Riftborne.Core` — `Gameplay` never references a concrete `MovementController`. Under Photon Fusion (Phase 6), step [5] instead writes the command into the authoritative tick input, and [6] runs inside `FixedUpdateNetwork` on the host, keeping the same data shape.

---

## 8. Multiplayer Boundary (Photon Fusion)

Fusion runs **shared mode with host authority**. The command layer is the seam: locally issued `ICommand`s become network inputs; movement and combat resolution execute on the authoritative peer inside Fusion's `NetworkBehaviour.FixedUpdateNetwork`. `[Networked]` properties hold replicated state (health, position, resources); the `EventBus` remains **client-local** for presentation. This keeps single-player and multiplayer sharing one gameplay codebase — only the input/resolution wiring in `Riftborne.App` differs.

---

## 9. Full Folder & File Map (All 7 Phases)

```
Assets/Scripts/
├── Core/                              # Riftborne.Core.asmdef
│   ├── DI/        DIContainer.cs, IInstaller.cs, IInjectable.cs, Lifecycle.cs
│   ├── Events/    EventBus.cs, IEventBus.cs, Signals/*.cs
│   ├── Pooling/   ObjectPool.cs, IPoolable.cs
│   ├── Contracts/ IUnit.cs, ICommand.cs, IAbility.cs, IResourceModel.cs
│   └── Registry/  UnitRegistry.cs
│
├── Gameplay/                          # Riftborne.Gameplay.asmdef
│   ├── Camera/     RTSCamera.cs, CameraBounds.cs
│   ├── Input/      GestureRouter.cs, InputInterpreter.cs, TouchConfig.cs
│   ├── Selection/  SelectionService.cs, SelectionBox.cs
│   ├── Raycast/    WorldRaycaster.cs
│   └── Commands/   CommandDispatcher.cs, MoveCommand.cs, AttackCommand.cs
│
├── Units/                             # Riftborne.Units.asmdef
│   ├── Unit.cs, UnitDefinition.cs, UnitFactory.cs
│   └── Movement/   MovementController.cs, SteeringSolver.cs
│
├── App/                              # Riftborne.App.asmdef
│   ├── Bootstrap.cs, GameKernel.cs, SceneContext.cs, GameInstaller.cs
│
│   ── Phase 2: Economy / Buildings / Production ──
├── Economy/   ResourceModel.cs, ResourceChangedSignal.cs, IncomeTicker.cs
├── Buildings/ BuildSystem.cs, BuildingDefinition.cs, ProductionQueue.cs, PopulationCap.cs
│
│   ── Phase 3: Heroes / XP / Abilities ──
├── Heroes/    Hero.cs, HeroDefinition.cs, HeroProgression.cs, XpCurve.cs,
│              AbilityDefinition.cs, AbilitySystem.cs, Inventory.cs, ItemDefinition.cs
│
│   ── Phase 4: AI ──
├── AI/        AIController.cs, BehaviorTree/*.cs, ThreatMap.cs, BuildPlanner.cs
│
│   ── Phase 5: Campaign ──
├── Campaign/  MissionDefinition.cs, ObjectiveSystem.cs, TriggerGraph.cs, SaveSystem.cs
│
│   ── Phase 6: Multiplayer (Photon Fusion) ──
├── Net/       NetworkInstaller.cs, NetworkUnit.cs, NetInputCollector.cs,
│              HostAuthority.cs, LobbyService.cs
│
│   ── Phase 7: Mobile Optimization ──
└── Mobile/    QualityScaler.cs, ThermalMonitor.cs, FrameBudget.cs, AddressableLoader.cs
```

ScriptableObject **assets** live under `Assets/Data/{Units,Heroes,Buildings,Factions,Abilities,Items}/`, separate from code, so designers iterate on balance without touching `Assets/Scripts/`.

---

## 10. Architecture Invariants (Review Checklist)

- [ ] No inner assembly references an outer one (compile-enforced by `.asmdef`).
- [ ] MonoBehaviours resolve services via `IInjectable.Inject`, never via static singletons.
- [ ] Gameplay loops run through `ITickable`/`IFixedTickable`, not ad-hoc `Update()`.
- [ ] EventBus signals are `struct`; no per-frame heap allocation on the hot path.
- [ ] Designer data is ScriptableObjects; no balance numbers hardcoded in systems.
- [ ] Pooled spawnables implement `IPoolable`; nothing `Instantiate`s in combat frames.
- [ ] Single-player and multiplayer share the same `ICommand`/`IUnit` contracts.
