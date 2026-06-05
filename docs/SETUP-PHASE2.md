# Scene Setup — Phase 2 (Economy, Buildings, Production)

Builds on `SETUP.md` (Phase 1 scene). Adds harvesting, buildings, and production.
A **Dev Sandbox** IMGUI panel lets you exercise everything without a real HUD.

## 1. ScriptableObject assets

Create these via `Assets → Create → Riftborne → …`:

- **Resource Node** (Gold): `resourceType = Gold`, `totalAmount = 12000`, `gatherRatePerTrip = 10`, `tripGatherSeconds = 1.4`.
- **Resource Node** (Wood): `resourceType = Wood`, `unlimited = true`, `gatherRatePerTrip = 8`.
- **Unit Definition** (Worker): cheap, `foodCost = 1`, low `moveSpeed`.
- **Unit Definition** (Soldier): your test combat unit, `foodCost = 2`.
- **Building Definition** (Main Base): `buildingType = MainBase`, `isResourceDropOff = true`,
  `foodProvided = 10`, `producibleUnits = [Worker]`, big `maxHealth`, `buildTimeSeconds = 0` ok for pre-placed.
- **Building Definition** (Barracks): `buildingType = Barracks`, `goldCost = 160`, `woodCost = 40`,
  `buildTimeSeconds = 25`, `producibleUnits = [Soldier]`.
- *(Optional)* **Faction Economy Profile**: starting Gold/Wood/Food.

## 2. Prefabs

**Resource node** (Gold mine / Tree):
1. Any mesh (cube/rock), **Layer = Selectable**, with a Collider.
2. Add **`ResourceNode`**, assign its Resource Node definition.
3. Make it a prefab; place a gold mine and a tree-cluster in the scene.

**Worker prefab** (must combine movement + selection + harvest):
1. Capsule, **Layer = Selectable**, Collider.
2. Add **`SteeringUnitMovement`** (or `NavMeshUnitMovement`).
3. Add **`Unit`** + assign the Worker definition.
4. Add **`Harvester`**.
5. Save as prefab and assign it to the Worker Unit Definition's `prefab` field.

**Main Base prefab:**
1. A box mesh, **Layer = Selectable**, Collider sized to footprint.
2. Add **`Building`** + assign the Main Base definition.
3. *(Optional)* assign a child `modelRoot` to get the "rise from ground" build animation.
4. Save as prefab; assign to the Main Base definition's `prefab`.
5. **Place one in the scene** — scene-placed buildings start operational, so it's an
   instant drop-off + food provider for the player.

**Barracks prefab:**
1. Same as Main Base, add **`Building`** (assign Barracks def) **and `ProductionComponent`**.
2. Save as prefab; assign to the Barracks definition's `prefab` (used by placement).

## 3. Wire the bootstrap

On **GameBootstrap**: optionally assign a **Faction Economy Profile**, or set the
fallback Gold/Wood/Food fields (defaults: 500 / 200 / 10).

Add these scene objects (each is auto-injected by the bootstrap):

- **`BuildingPlacementController`** — add to any scene object (e.g. an empty `Systems` GO).
- **`DevSandbox`** — add to `Systems`. Assign:
  - `Worker To Spawn` = Worker definition
  - `Unit To Train` = Soldier definition
  - `Building To Place` = Barracks definition
  - `Placement` = the `BuildingPlacementController` above

## 4. Play loop

1. **Press Play.** The Dev Sandbox panel shows Gold/Wood and Food.
2. **Spawn Worker** (or train one at the Main Base — tap the base, then "Train at selected"
   if the base produces workers).
3. **Tap the worker to select it**, then **tap the gold mine** → it walks to the mine,
   gathers, carries to the Main Base, deposits (Gold ticks up), and loops.
4. **Place Building** → a ghost follows your pointer (grid-snapped). **Tap** to confirm —
   cost is deducted and the Barracks constructs over `buildTimeSeconds`.
5. **Tap the finished Barracks**, then **Train at selected** → a Soldier trains (cost +
   food deducted), then spawns at the rally point. Training is **blocked at the Food cap**.

## What to verify (acceptance criteria)

- [ ] Worker auto-harvests; Gold/Wood rise in the ledger.
- [ ] Placing a building consumes resources and blocks when unaffordable.
- [ ] Building constructs over time, then becomes a drop-off / adds food.
- [ ] Training deducts cost, respects the Food cap, and spawns at the rally point.
- [ ] All numbers come from ScriptableObjects — none hardcoded.

## Notes / coming later

- **Tower** is a `Building` with health only for now; its attack lands in **Phase 3** (combat).
- Production progress bars, build menu, and the resource HUD are **Phase 7** UI work
  (the data is already published via `ResourceChangedEvent` / `PopulationCapChangedEvent`).
- Worker assignment balancing across nodes (`maxGatherers`) is a future refinement.
- **Food model:** a unit consumes its Food when it **spawns** (via `UnitFactory`) and frees it
  when it despawns/dies — so `FoodUsed` always equals the living population. Units **hand-placed
  in the scene** (not spawned through production or the Dev "Spawn Worker" button) bypass the
  factory and therefore don't count toward Food. Spawn test units via production/Demo to see
  accurate Food numbers.
