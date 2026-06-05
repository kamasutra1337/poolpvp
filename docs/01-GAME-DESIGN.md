# RIFTBORNE — Core Game Design

> World: **Aethel**, a sundered continent of floating shards drifting in the wake of **the Sundering**.
> Genre: original real-time strategy (RTS). Platforms: Android + iOS, mobile-first, touch controls, 60 FPS target on mid-tier devices.

This document defines the **core loop**, **match flow & pacing**, **victory conditions**, **map structure**, the **Food/population system**, the **upkeep/tax mechanic**, and **skirmish match settings**. Companion docs cover economy/buildings (`02`), heroes (`03`), AI (`04`), campaign (`05`), and multiplayer (`06`).

---

## 1. Core Loop

The match-level loop is the genre's classic five-beat cycle, tuned for a touch-first, shorter-session mobile context:

```
GATHER  →  BUILD  →  EXPAND  →  ARMY  →  FIGHT
   ↑__________________________________________|
            (each fight feeds back into gather/expand)
```

| Beat | Player intent | Primary systems | Resources touched |
|------|---------------|-----------------|-------------------|
| **Gather** | Saturate resource nodes with workers | `GatherCommand`, `ResourceNode`, `EconomyService` | Gold, Wood |
| **Build** | Place production + tech structures | `BuildCommand`, `BuildingPlacementController`, `ProductionQueue` | Gold, Wood, Food cap |
| **Expand** | Claim a second/third base near nodes | `ExpansionMarker`, `TownHallDefinition` | Gold, Wood |
| **Army** | Train units, level the Hero | `UnitFactory`, `HeroProgressionService` | Gold, Wood, Food, Mana |
| **Fight** | Engage enemy army, camps, objectives | `SelectionService`, `AttackMoveCommand`, `CombatResolver` | XP, map control, loot |

**Design intent:** every beat should be reachable with one-thumb input. Selection, attack-move, and build placement are all designed around a single-finger tap/drag plus a context **radial command wheel** (see `Riftborne.Gameplay/Input/GestureRouter`). The loop closes when a won fight converts into more gather/expand capacity; a lost fight forces a retreat back to *Gather/Build* to rebuild.

### 1.1 Data flow per beat
- **Gather:** `Worker` units run a state machine (`Idle → MoveToNode → Harvest → ReturnToDropoff → Deposit`). On deposit, `EconomyService.Add(ResourceType, amount)` raises `ResourcesChangedEvent` on the `EventBus`. HUD counters subscribe and update.
- **Build:** `BuildingPlacementController` raycasts the world (`WorldRaycaster`) to a grid cell, validates footprint + cost via `EconomyService.CanAfford`, then issues a `BuildCommand`. Construction ticks on a server-authoritative timer.
- **Army:** `ProductionQueue` (a `ScriptableObject`-driven queue on each producing building) consumes resources up-front, then spawns via `UnitFactory.Create(UnitDefinition, spawnPoint)`. Food is checked against the population cap *before* enqueue.

---

## 2. Match Flow & Pacing

A standard 1v1 skirmish on a **Standard** map targets **12–18 minutes**. Sessions are deliberately tighter than PC RTS to respect mobile session length, battery, and thermals.

### 2.1 Early game — *Opening* (0:00–4:00)
- Start with **1 Town Hall**, **5 Workers**, **1 Hero** (un-summoned or at base, faction-dependent), **Food cap 12**.
- Goals: worker saturation on the main Gold/Wood nodes, first supply structure, first production building, scout the nearest neutral camp.
- Tension: deciding when to push the Hero into a **green (easy) neutral camp** for first XP vs. holding economy.
- Combat is small-scale (Hero + 2–4 units). No fortified pushes yet.

### 2.2 Mid game — *Development* (4:00–10:00)
- First **expansion** (second Town Hall) typically lands ~5:00–7:00.
- Tech tier 2 unlocks faction-defining units (e.g. Valebright clerics, Ironmaw beastriders, Hollow Court raisers, Thornweald treants).
- Hero reaches **levels 3–5**, gaining a second active ability and meaningful XP from **yellow/orange neutral camps** that drop items into the 6-slot inventory.
- Map control begins: lane skirmishes, camp contests, harassment of enemy gather lines.
- **Upkeep/tax** (Section 6) becomes a live pressure: over-extending population taxes gather income.

### 2.3 Late game — *Climax* (10:00+)
- Armies hit the population cap (default **80 Food**), Hero approaches **levels 7–10** with an **Ultimate**.
- Set-piece battles around the **Rift Shard** central objective and contested expansions.
- Tier-3 tech: siege (Valebright), apex monsters (Ironmaw), blight engines (Hollow Court), ancient treants (Thornweald).
- Matches resolve via decisive battle, base destruction, or objective hold. If neither side breaks, the **match timer / sudden-death escalation** (Section 5) forces a conclusion.

### 2.4 Day/Night cycle
RIFTBORNE uses a **shard-light cycle** as a soft pacing lever, not a hard mechanic gate.

| Phase | Duration | Effects |
|-------|----------|---------|
| **Day** | 4:00 | Full vision range. Neutral camps passive. |
| **Night** | 2:00 | Vision range −25% for most units; **Thornweald** stealth units gain bonus concealment; some neutral camps grow more aggressive; Mana regen +15% for all Heroes (the shards "glow"). |

Day/Night is driven by `DayNightController` broadcasting `PhaseChangedEvent`. It rewards scouting (wards/seers) and gives Thornweald and night-fighting comps a designed tempo window without dominating the match.

---

## 3. Victory Conditions

Configurable per match; defaults below.

| Mode | Win condition | Default |
|------|---------------|---------|
| **Annihilation** | Destroy all enemy production structures (Town Halls + barracks-class buildings). | On |
| **Headquarters** | Destroy all enemy **Town Halls**. Faster, lower-grind. | Off |
| **Rift Domination** | Hold the central **Rift Shard** objective for a cumulative **180s** while no enemy contests it. | Off |
| **Last Standing** | Free-for-all / team: last player or team with structures wins. | FFA default |

**Surrender:** available after 5:00 via the pause menu; in team modes requires majority vote.
**Disconnect:** in ranked, a dropped player's units enter `AIHandoff` (basic defensive AI) for a grace window before forfeiting (see `06-MULTIPLAYER`).

---

## 4. Map Structure

Maps are authored as Unity scenes baked with a NavMesh and a logical **shard graph**. The floating-shard fiction is expressed as discrete landmasses joined by **rift bridges** (chokepoints) and a few **leap pads** (one-way fast traversal) for flank play.

### 4.1 Standard 1v1 layout

```
 [Start A] ── lane (top) ── [Neutral camp] ── [Rift Shard] ── [Neutral camp] ── lane ── [Start B]
     │                                            │                                        │
   Natural A ──── lane (mid, bridge choke) ───────┼──────── lane (mid) ──────── Natural B
     │                                            │                                        │
 [Expansion A2] ─ lane (bottom) ─ [Neutral camp] ─┴─ [Neutral camp] ─ lane (bottom) ─ [Expansion B2]
```

- **Lanes:** 3 broad lanes (top / mid / bottom) connecting bases, with mid passing through the **central bridge choke** and the **Rift Shard**.
- **Start base:** main Town Hall + the richest Gold node + an adjacent Wood line.
- **Natural expansion:** safe second base, one short walk from main, lightly defended by terrain.
- **Contested expansions:** 1–2 richer expansions placed near the map center — high reward, high risk.
- **Neutral creep camps:** 4–8 per map, color-graded by difficulty:

| Camp tier | Color | Hero level target | Reward |
|-----------|-------|-------------------|--------|
| Easy | Green | 1–2 | Small XP, common item, small Gold |
| Medium | Yellow | 3–5 | Moderate XP, uncommon item |
| Hard | Orange | 5–7 | High XP, rare item, charges |
| Boss | Red | 7+ | Big XP, powerful item, map buff |

- **Rift Shard (center):** the marquee neutral objective. Capturing/holding grants a **global buff** (e.g. +10% gather rate or +1 Food regen) and is the win condition in *Rift Domination*.
- **Vision blockers:** shard edges, fog walls, and high ground that grants +vision and a **+15% ranged accuracy** bonus to occupants.

### 4.2 Map sizes & player counts

| Map class | Players | Expansions/player | Match target |
|-----------|---------|-------------------|--------------|
| Skirmish | 1v1 | 2–3 | 12–18 min |
| Standard | 2v2 | 2 | 18–28 min |
| Large | 3v3 / FFA-6 | 1–2 | 25–40 min |

Maps are data-driven: spawn points, node placements, and camp definitions live in a `MapDefinition` ScriptableObject so designers can re-tune without code changes.

---

## 5. Food / Population System

Population is capped by **Food**, supplied by Food-providing structures. This is the throttle that paces army growth.

### 5.1 Rules
- Each combat/worker unit has a **`foodCost`** field on its `UnitDefinition` (Workers = 1, basic infantry = 2, cavalry/casters = 3, elites = 4–5, Hero = 0).
- Current population = Σ `foodCost` of all living owned units.
- **Food cap** = base (12) + Σ Food provided by structures, **hard-capped at 80** by default.
- Training is blocked when `currentPop + unit.foodCost > foodCap`; the UI shows **"Food required"**.

### 5.2 Food sources by faction (flavor, same numbers)

| Faction | Food structure | Food / building |
|---------|----------------|-----------------|
| Valebright Accord | Granary Hall | +10 |
| Ironmaw Clans | War Totem | +10 |
| Hollow Court | Bone Reliquary | +10 |
| Thornweald Covenant | Lifebloom Grove | +10 |

- Town Halls provide a base **+12**.
- Destroyed Food structures **reduce the cap**; if pop now exceeds cap, no units die — but training is locked and **upkeep tax** (below) may worsen.

### 5.3 Implementation
`PopulationService` aggregates `foodCost` from `UnitRegistry` and Food provision from a `FoodProviderComponent` on buildings. It raises `PopulationChangedEvent`; the `ProductionQueue` queries `PopulationService.CanTrain(def)` before enqueueing.

---

## 6. Upkeep / Tax Mechanic

To discourage death-ball stalling and reward aggression + expansion, RIFTBORNE uses a **graduated upkeep tax** on resource income, keyed to current population. This mirrors the genre's "upkeep" idea with original tuning.

| Tier | Population (Food used) | Gold income multiplier | Wood income multiplier |
|------|------------------------|------------------------|------------------------|
| **No Upkeep** | 0–30 | ×1.00 | ×1.00 |
| **Low Upkeep** | 31–55 | ×0.70 | ×0.85 |
| **High Upkeep** | 56–80 | ×0.45 | ×0.70 |

- The tax applies to **deposited income**, not stored resources. A Worker carrying 10 Gold deposits `10 × multiplier` (rounded) when the player is in a taxed tier.
- Tax is computed in `EconomyService.ApplyUpkeep(amount, resourceType)` using the tier from `PopulationService.CurrentTier`. The HUD shows the active tier and a live **effective income** readout so players understand the trade-off.
- **Design effect:** small, mobile armies stay fully efficient; big armies pay for it, so players must *use* a large army quickly or fall behind economically. Expanding (more Food cap headroom doesn't reduce tax — *population used* does) pushes players to spend, not hoard.

> Mana, the Hero resource, is **not** taxed. It regenerates passively (+1.0/s base, +15% at night) and from items/abilities.

---

## 7. Skirmish Match Settings

Exposed in the pre-match lobby (`SkirmishConfig` ScriptableObject + lobby UI). All are network-replicated defaults the host sets.

| Setting | Options | Default |
|---------|---------|---------|
| Map | Map pool (data-driven) | Random |
| Players / Teams | 1v1, 2v2, 3v3, FFA up to 6 | 1v1 |
| Victory condition | Annihilation / Headquarters / Rift Domination / Last Standing | Annihilation |
| Starting resources | Standard (500 Gold / 200 Wood) / Quick (1000/400) / Rich (2000/800) | Standard |
| Starting workers | 5 / 8 / 12 | 5 |
| Food cap max | 60 / 80 / 100 | 80 |
| Upkeep tax | On / Off | On |
| Day/Night cycle | On / Off | On |
| Neutral camps | On / Off | On |
| Game speed | Slow (0.85×) / Normal (1.0×) / Fast (1.2×) | Normal |
| Match timer | Off / 20 / 30 min (sudden-death escalation) | Off |
| AI difficulty (vs AI) | Easy / Normal / Hard / Brutal | Normal |
| Random factions | On / Off | Off |

**Sudden-death escalation:** if the match timer is enabled and reached, the **Rift Shard** spawns escalating hazards and all structures take ramping decay damage, forcing a resolution within ~3 minutes.

---

## 8. Early-Economy Tuning Table

Reference numbers for **Phase 2 (Economy)** balancing on a **Standard** map at **Normal** speed, default settings. These feed the economy spreadsheet and `EconomyService` / `UnitDefinition` defaults. All values are first-pass and live in ScriptableObjects for iteration.

### 8.1 Resource & worker baselines

| Parameter | Value | Notes |
|-----------|-------|-------|
| Starting Gold | 500 | `SkirmishConfig.startGold` |
| Starting Wood | 200 | `SkirmishConfig.startWood` |
| Starting Food cap | 12 | Town Hall base |
| Worker cost | 60 Gold | `UnitDefinition.cost` |
| Worker train time | 14 s | `UnitDefinition.buildTime` |
| Worker `foodCost` | 1 | — |
| Gold per trip | 10 | per Worker deposit |
| Gold round-trip time | ~6.0 s | walk + mine + return (saturated node) |
| Effective Gold / Worker / min | ~100 | pre-upkeep, ~6 trips/min |
| Wood per trip | 8 | per Worker deposit |
| Wood round-trip time | ~7.5 s | — |
| Effective Wood / Worker / min | ~64 | pre-upkeep |
| Gold node capacity | 12,000 | depletes; forces expansion |
| Wood (tree) per tree | 200 | finite |

### 8.2 Build & supply baselines

| Structure | Gold | Wood | Build time | Provides |
|-----------|------|------|------------|----------|
| Town Hall (expansion) | 350 | 150 | 45 s | +12 Food, drop-off |
| Food structure (per faction) | 80 | 20 | 25 s | +10 Food |
| Tier-1 production (barracks-class) | 150 | 60 | 35 s | unit training |

### 8.3 Opening timing milestones (target, optimal play)

| Time | Milestone | Workers | Food used / cap |
|------|-----------|---------|-----------------|
| 0:00 | Match start | 5 | 5 / 12 |
| 0:30 | 1st Food structure started | 6 | 6 / 12 |
| 1:15 | 1st production building started | 8 | 8 / 22 |
| 2:00 | Hero pushed to 1st green camp | 9 | 9 / 22 |
| 3:00 | 2nd Food structure; ~10 workers | 11 | 11 / 32 |
| 4:00 | Tech tier-2 building started | 12 | 12 / 32 |
| 5:30 | Natural expansion (Town Hall) placed | 14 | ~16 / 44 |
| 7:00 | First real army (8–12 supply) + Hero L3–4 | 16 | ~30 / 44 |

These milestones define the **"economic clock"** the AI (`04-AI`) and the campaign tutorials (`05-CAMPAIGN`) pace against. Deviations of more than ~20s from this clock are the signal designers use when tuning costs and build times.

---

## 9. Mobile-First Design Notes

- **One-thumb reachability:** core actions (select, attack-move, build, ability cast) all reachable via tap + radial wheel; no required two-finger combos for primary play.
- **Session length:** 12–18 min skirmish target fits a commute; sudden-death prevents marathon stalls.
- **Thermal/battery:** capped pop (80) and bounded unit counts keep simulation + draw calls within mid-device 60 FPS budget (see `07-MOBILE-OPTIMIZATION`).
- **Readability:** color-graded neutral camps, clear Food/upkeep HUD readouts, and large lane silhouettes keep state legible on small screens.

---

*Canon names used: Aethel, the Sundering, Rift Shard, rift bridges, Valebright Accord, Ironmaw Clans, Hollow Court, Thornweald Covenant. Resources: Gold, Wood, Mana, Food. All original — no third-party IP.*
