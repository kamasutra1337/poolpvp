# Scene Setup — Phase 4 (Skirmish AI)

Builds on Phases 1–3. Stands up a self-running AI opponent that harvests, builds,
trains, and attacks — issuing the **same** commands the player uses (no cheating
beyond the named difficulty handicaps).

## 1. ScriptableObjects

Create via `Assets → Create → Riftborne/AI → …`:

- **Difficulty Settings** (one per tier). Example **Medium**: `resourceMultiplier = 1.0`,
  `apmCap = 90`, `reactionDelay = 0.25`, `proactiveSupply = true`, `useAbilities = true`.
  **Easy**: `resourceMultiplier = 0.9`, `reactionDelay = 0.5`. **Hard**: `1.15`, `0.18`.
- **AI Profile** (the opponent loadout + thresholds):
  - `difficulty` = a Difficulty Settings asset
  - `startingGold/Wood/FoodCap`
  - `workerUnit` = the **worker** UnitDefinition (its prefab must have a `Harvester`)
  - `armyUnits[]` = your combat UnitDefinitions (their prefabs must have `AttackComponent`)
  - `townHall` = a BuildingDefinition that **is a drop-off, provides Food, and produces the worker**
  - `productionBuilding` = e.g. Barracks (produces `armyUnits`)
  - `supplyBuilding` = e.g. Farm (`foodProvided > 0`)
  - `workerTarget` (e.g. 8), `armyAttackThreshold` (e.g. 6), `armyRetreatThreshold` (e.g. 2),
    `buildSpacing` (e.g. 6)

## 2. Prefab requirements

- **AI town hall prefab:** `Building` (def with `isResourceDropOff = true`, `foodProvided > 0`,
  `producibleUnits = [worker]`) **+ `ProductionComponent`**. This lets the AI train workers
  through the normal production path.
- **Production building prefab (Barracks):** `Building` + `ProductionComponent`, def
  `producibleUnits = [your army units]`.
- **Army unit prefab:** `Unit` + movement + **`AttackComponent`** (so the AI's snapshot sees it
  as army and it can auto-attack). No `Harvester`.
- **Worker prefab:** `Unit` + movement + **`Harvester`** (no `AttackComponent`).
- Place a few **ResourceNode**s (gold mine + trees) near the AI base position.

## 3. Wire the opponent

1. Create an empty GameObject **AI_Opponent** (place it where the AI base should be).
2. Add **`AiBootstrapper`**. Set:
   - `Owner Id = 1` (enemy slot; the player is 0)
   - `Profile` = your AI Profile
   - `Base Position` = leave `(0,0,0)` to use this object's transform, or set explicitly
   - `Starting Workers = 3`

On play, `AiBootstrapper` registers the AI player (with its gather handicap), places the
town hall (operational), seeds workers, and registers a brain with `AiService`. The brain
ticks at the difficulty's `reactionDelay` cadence (driven by the bootstrap, not `Update`).

## 4. What to expect

- Workers auto-distribute to gold/wood; Gold/Wood climb (Hard ×1.15, Easy ×0.9 on **gathered** income).
- The AI builds a Barracks, keeps Food ahead of demand with Farms, and trains an army.
- When the army reaches `armyAttackThreshold`, it marches on your nearest building/units;
  it falls back when whittled to `armyRetreatThreshold`, then regroups.

## Acceptance criteria (roadmap)

- [ ] AI opens a base, harvests, reaches a stable economy unassisted.
- [ ] Trains a sensible army, attack-moves to the enemy, retreats below threshold.
- [ ] Difficulty presets feel different (resource handicap + reaction delay).
- [ ] 60 FPS held: the brain is time-sliced (low-cadence tick), not per-frame.

## Notes / refinements (documented next steps)

- **Build-order execution** (`BuildOrderSO` with supply/time triggers) and the **utility
  Strategic Planner** are the next refinement; the slice uses robust heuristic macro.
- **ThreatMap / influence grid** is approximated by nearest-enemy targeting; the full coarse
  grid (design §4.2) and per-unit Behavior-Tree micro (kiting, ability combos, focus-fire) come next.
- **Hero use by the AI** (recruit/level/cast) and the **APM token bucket** are stubbed in data
  (`apmCap`, `useAbilities`) but not yet enforced — a follow-up.
- AI building placement uses a golden-angle ring with no overlap/validity check yet.
