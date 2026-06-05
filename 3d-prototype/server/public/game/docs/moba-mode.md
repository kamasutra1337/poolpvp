# Rift Clash — MOBA (DOTA-style) Mode — Architecture Plan

A second game mode for STRATEGY-ONLINE: several players each control **one hero** (no workers, no
base-building). Both teams push **lanes of towers** to raze the enemy **Ancient** (Town Hall).

This file is the design contract. The current build already lays the shared groundwork; the lane map +
multiplayer netcode are the remaining work.

## Already in place (shared with Skirmish)
- **Heroes**: 3 classes (Warden / Archon / Nightshade) with abilities, talents (L2/4/6/8), levels, revive.
- **Artifacts**: 24 in `data.ITEMS` (weapon / armor / trinket slots), 6 equip slots (`ITEM_MAX`), bought at the
  Merchant, dropped by neutral camps, and **looted from slain enemy heroes** (`die()` → `spawnPickup`). Stats:
  dmg / hp / speed / range / lifesteal / crit / regen — all applied in `equipItem`.
- **Towers** (5 levels, 3 branches), **Town Hall** (keep) with `razeKeep` win check (`checkKeeps`).
- **Neutral camps** that respawn, **capturable points** (obelisks / mercenary camps).
- **Mode hook**: `data.GAME_MODES` (`skirmish` | `moba`) + `state.mode`. `GAME_MODES.moba` declares
  `heroesOnly`, `canBuild:false`, `lanes:3`, `towersPerLane:3`, `win:'razeAncient'`.

## To build for MOBA
1. **Map generator** (`buildMobaMap()` in a new `src/maps/moba.js`): two Ancients in opposite corners, **3 lanes**
   of `towersPerLane` towers each (owner-locked, invulnerable until the tower ahead falls), a neutral jungle of
   camps between lanes, a Merchant/fountain per team.
2. **Mode gate** in sim/hud/main keyed on `state.mode==='moba'`:
   - skip worker/economy/build UI (`canBuild:false`), spawn each player a hero at their fountain.
   - replace the win check with `razeAncient` (enemy Ancient destroyed).
   - **lane creeps**: periodic NPC waves auto-march each lane (reuse `cmdMove` amove + `creditKill` for last-hits).
   - fountain heal + buyback; respawn timer scales with hero level.
3. **Tower lane-lock**: a tower only takes damage once the enemy tower in front of it is dead (gate in
   `dealDamage` on `t.laneNext`).
4. **Multiplayer**: authoritative sim on a host; inputs = hero commands + ability casts + item buys. The sim is
   already deterministic per-tick (`updateSim(dt)`), so lockstep or host-relay both fit. Each client owns one
   hero (`owner` slot); spectators read-only. (Netcode is the big remaining piece — out of scope for the
   single-player prototype but the sim shape supports it.)

## Win conditions
- `razeKeep` (skirmish): destroy the single enemy Town Hall — already implemented (`checkKeeps`).
- `razeAncient` (moba): same check, but the keep is the lane-protected Ancient and lanes must be cleared first.
