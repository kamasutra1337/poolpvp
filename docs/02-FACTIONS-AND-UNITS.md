# RIFTBORNE — Factions & Unit Rosters

> Document 02 of the RIFTBORNE design + technical blueprint.
> World: **Aethel**, a sundered continent of floating shards left by **the Sundering**.
> Engine: Unity 6 (6000.x), URP, C#, Addressables, ScriptableObjects, Photon Fusion.
> All names, lore, and unit designs are original and IP-safe.

This document defines the full unit rosters for the four playable factions, the damage-type vs armor-type matrix used by the combat resolver, and the diminishing-returns armor formula implemented in code.

---

## 1. Stat Conventions & Data Contracts

Every unit is authored as a `UnitDefinition` ScriptableObject in `Riftborne.Units` and registered at boot through `UnitRegistry` (`Riftborne.Core`). The combat resolver and economy systems read these fields directly — no magic numbers in code.

`UnitDefinition` (relevant fields):

| Field | Type | Meaning |
|-------|------|---------|
| `displayName` | `string` | Roster name (localization key derived from this). |
| `role` | `UnitRole` (enum) | Worker, Melee, Ranged, Siege, Flying, Caster. |
| `maxHealth` | `float` | HP pool. |
| `baseDamage` | `float` | Damage per hit before type modifier. |
| `damageType` | `DamageType` (enum) | Edge, Pierce, Crush, Arcane. |
| `armorValue` | `float` | Raw armor points fed into the DR formula. |
| `armorType` | `ArmorType` (enum) | Unarmored, Hide, Mail, Plated, Ethereal, Structure. |
| `attackInterval` | `float` | Seconds between attacks (lower = faster). |
| `attackRange` | `float` | Meters; melee ≈ 1.0–1.5. |
| `moveSpeed` | `float` | Meters/second on NavMesh agent. |
| `goldCost` / `woodCost` / `foodCost` | `int` | Resource + population cost. |
| `buildTime` | `float` | Production seconds at standard build speed. |
| `abilityRefs` | `AbilityDefinition[]` | Active / Passive / Ultimate references. |

**Units of measure:** HP and Damage are flat points. AttackSpeed below is the **attack interval in seconds** (so 1.2 means one hit every 1.2 s). Range and MoveSpeed are in meters and m/s respectively. BuildTime is in seconds.

---

## 2. Damage-Type vs Armor-Type Matrix

Four **damage types** and six **armor types** (all original). The resolver multiplies post-armor damage by the matrix coefficient. The matrix is authored as a `DamageMatrixConfig` ScriptableObject (`Riftborne.Core`) so designers can re-tune without recompiling.

| Damage ↓ \ Armor → | Unarmored | Hide | Mail | Plated | Ethereal | Structure |
|--------------------|:---------:|:----:|:----:|:------:|:--------:|:---------:|
| **Edge** (swords, claws) | 1.10 | 1.00 | 0.90 | 0.70 | 0.50 | 0.65 |
| **Pierce** (arrows, spears) | 1.25 | 1.15 | 0.85 | 0.65 | 0.50 | 0.40 |
| **Crush** (hammers, siege) | 0.85 | 0.90 | 1.10 | 1.25 | 0.55 | 1.50 |
| **Arcane** (spells, blight) | 1.00 | 1.00 | 1.00 | 1.00 | 1.40 | 0.75 |

**Reading the matrix:**
- **Pierce** shreds Unarmored/Hide (workers, beasts, archers) but is poor against Structures.
- **Crush** is the answer to Plated and Structures (siege identity) but weak vs nimble Unarmored.
- **Arcane** ignores physical armor profiles (flat 1.00 vs all physical types) and is the only reliable counter to **Ethereal** ghosts/spirits.
- **Edge** is the dependable generalist with no hard weakness but no spike either.

`Structure` armor is reserved for buildings (covered in Doc 03) and the few "walking fortress" units (treants, battering rams).

---

## 3. Armor & Damage Resolution Formula

Armor uses **diminishing returns** so stacking armor never reaches 100% immunity. This is the exact formula in `CombatResolver.ResolveHit()`:

```csharp
// reduction = 0.06*armor / (1 + 0.06*armor)
public static float ArmorReduction(float armor)
{
    const float k = 0.06f;
    float a = k * armor;            // armor can be negative (debuffs); clamp inside Mathf if needed
    return a / (1f + a);
}

public float ResolveHit(in HitContext ctx)
{
    float typeMult   = _matrix.Get(ctx.damageType, ctx.armorType); // table §2
    float reduction  = ArmorReduction(ctx.targetArmor);            // 0..<1
    float mitigated  = ctx.rawDamage * typeMult * (1f - reduction);
    return Mathf.Max(0f, mitigated);
}
```

**Worked reference points** (effective % damage reduction):

| Armor | Reduction |
|------:|:---------:|
| 0 | 0% |
| 3 | 15.3% |
| 5 | 23.1% |
| 8 | 32.4% |
| 12 | 41.9% |
| 20 | 54.5% |

So a Plated knight with **8 armor** struck by a **20-damage Edge** hit takes `20 × 0.70 × (1 − 0.324) ≈ 9.5` damage. The same knight hit by **Crush** takes `20 × 1.25 × 0.676 ≈ 16.9`. This is the intended siege-beats-armor loop.

---

## 4. Valebright Accord — Order & Light

Disciplined holy military. High armor, sustain via clerics, strong defensive sieges. Damage types skew **Edge** and **Crush**; armor skews **Mail/Plated**.

| Name | Role | HP | Damage | Armor | AtkSpd | Range | MoveSpd | Gold | Wood | Food | Build | Ability Note |
|------|------|---:|-------:|------:|-------:|------:|-------:|-----:|-----:|-----:|------:|--------------|
| Acolyte | Worker | 60 | 4 (Edge) | 0 (Unarmored) | 1.6 | 1.0 | 3.4 | 50 | 0 | 1 | 14 | Passive: +15% gather rate near a Chapel. |
| Vanguard | Melee | 200 | 18 (Edge) | 6 (Plated) | 1.2 | 1.2 | 3.2 | 130 | 10 | 2 | 24 | Active: *Shield Wall* — +4 armor, −30% speed for 5 s. |
| Longbowman | Ranged | 110 | 16 (Pierce) | 1 (Mail) | 1.3 | 7.0 | 3.4 | 120 | 30 | 2 | 22 | Active: *Volley* — area Pierce shot, 8 s cooldown. |
| Bastion Engine | Siege | 380 | 55 (Crush) | 3 (Structure) | 2.6 | 9.0 | 1.9 | 240 | 140 | 4 | 40 | Passive: +50% damage vs Structure; immobile while firing. |
| Skylance | Flying | 150 | 20 (Pierce) | 2 (Mail) | 1.4 | 6.5 | 5.2 | 200 | 40 | 3 | 30 | Active: *Dive* — +60% damage on next hit, 10 s cooldown. |
| Cleric | Caster | 90 | 9 (Arcane) | 0 (Unarmored) | 1.8 | 6.0 | 3.4 | 150 | 0 | 3 | 28 | Active: *Mend* — heal 80 HP over 4 s, 60 mana. |

**Identity:** Slow, expensive, sticky. Wins prolonged fights through Cleric sustain and Bastion-Engine zoning. Weak to mobility and Arcane burst.

---

## 5. Ironmaw Clans — Savage Raiders

Aggressive, cheap, fast bodies. Beastriders and brutes. Damage skews **Edge/Crush**, armor skews **Hide**. Low sustain, high tempo.

| Name | Role | HP | Damage | Armor | AtkSpd | Range | MoveSpd | Gold | Wood | Food | Build | Ability Note |
|------|------|---:|-------:|------:|-------:|------:|-------:|-----:|-----:|-----:|------:|--------------|
| Drudge | Worker | 70 | 5 (Crush) | 1 (Hide) | 1.6 | 1.0 | 3.6 | 50 | 0 | 1 | 13 | Passive: can repair structures (50% of build rate). |
| Maw Reaver | Melee | 230 | 22 (Edge) | 2 (Hide) | 1.1 | 1.3 | 3.6 | 110 | 5 | 2 | 20 | Passive: *Bloodlust* — +10% atk speed under 50% HP. |
| Spinehurler | Ranged | 120 | 17 (Pierce) | 1 (Hide) | 1.4 | 6.0 | 3.6 | 110 | 20 | 2 | 20 | Active: *Crippling Spear* — −25% target move speed, 7 s. |
| Wreckwagon | Siege | 420 | 60 (Crush) | 2 (Structure) | 2.8 | 2.0 | 2.6 | 220 | 120 | 4 | 38 | Active: *Ram* — charge dealing Crush splash on impact. |
| Wyrmrider | Flying | 180 | 24 (Edge) | 2 (Hide) | 1.3 | 1.4 | 5.6 | 210 | 30 | 3 | 32 | Passive: ignores cliffs/shard gaps; +20% vs Workers. |
| Bonespeaker | Caster | 100 | 10 (Arcane) | 0 (Unarmored) | 1.8 | 5.5 | 3.6 | 150 | 0 | 3 | 28 | Active: *Frenzy* — allied unit +30% atk speed 6 s, 75 mana. |

**Identity:** Fastest army in the game. Cheap, replaceable bodies designed to snowball early. Punished if a push stalls — no healing, thin armor.

---

## 6. Hollow Court — Undeath & Necromancy

Attrition faction. Raise-dead recursion, blight zoning, **Ethereal** ghosts that dodge physical damage. Damage skews **Arcane/Edge**, armor mixes **Mail/Ethereal**.

| Name | Role | HP | Damage | Armor | AtkSpd | Range | MoveSpd | Gold | Wood | Food | Build | Ability Note |
|------|------|---:|-------:|------:|-------:|------:|-------:|-----:|-----:|-----:|------:|--------------|
| Husk | Worker | 55 | 4 (Edge) | 0 (Unarmored) | 1.7 | 1.0 | 3.3 | 45 | 0 | 1 | 12 | Passive: leaves a Corpse on death (fuel for Raise Dead). |
| Graveknight | Melee | 190 | 19 (Edge) | 5 (Mail) | 1.2 | 1.2 | 3.2 | 120 | 10 | 2 | 23 | Passive: *Undying* — 25% chance to revive at 30% HP once. |
| Boneshooter | Ranged | 100 | 15 (Pierce) | 1 (Mail) | 1.3 | 6.5 | 3.2 | 110 | 25 | 2 | 21 | Passive: hits apply 1 stack of Blight (−1 armor, 8 s). |
| Plague Catapult | Siege | 340 | 50 (Crush) | 2 (Structure) | 3.0 | 9.5 | 1.8 | 230 | 130 | 4 | 40 | Active: *Blight Pod* — lingering Arcane DoT zone, 12 s cd. |
| Wraith | Flying | 130 | 21 (Arcane) | 0 (Ethereal) | 1.4 | 1.5 | 5.0 | 200 | 20 | 3 | 30 | Passive: Ethereal — only Arcane/Crush hit at full value. |
| Necromancer | Caster | 95 | 11 (Arcane) | 0 (Unarmored) | 1.8 | 6.0 | 3.3 | 160 | 0 | 3 | 30 | Ultimate: *Raise Dead* — consume Corpses → 2 Husks, 100 mana. |

**Identity:** Out-attrites everyone via free units from corpses and self-revives. The only faction with Ethereal bodies, forcing opponents to invest in Arcane/Crush answers.

---

## 7. Thornweald Covenant — Fae & Nature

Mobility, stealth, ranged kiting, treants as walking fortresses. Damage skews **Pierce/Arcane**, armor skews **Hide**, plus one **Structure** bruiser. Strong scouting and ambush.

| Name | Role | HP | Damage | Armor | AtkSpd | Range | MoveSpd | Gold | Wood | Food | Build | Ability Note |
|------|------|---:|-------:|------:|-------:|------:|-------:|-----:|-----:|-----:|------:|--------------|
| Sprout Tender | Worker | 60 | 4 (Pierce) | 0 (Unarmored) | 1.6 | 1.0 | 3.6 | 50 | 0 | 1 | 13 | Passive: +20% Wood gather; can plant a free vision sapling. |
| Thornblade | Melee | 170 | 17 (Edge) | 3 (Hide) | 1.1 | 1.2 | 3.8 | 110 | 10 | 2 | 21 | Passive: *Ambush* — +50% damage from stealth on first hit. |
| Glade Archer | Ranged | 105 | 18 (Pierce) | 1 (Hide) | 1.2 | 7.5 | 3.8 | 120 | 30 | 2 | 22 | Active: *Mark* — target takes +15% Pierce for 6 s, 8 s cd. |
| Siege Bloom | Siege | 300 | 48 (Crush) | 2 (Structure) | 2.7 | 9.0 | 2.0 | 220 | 150 | 4 | 39 | Active: *Spore Burst* — Arcane splash that slows on hit. |
| Wispwing | Flying | 120 | 16 (Arcane) | 0 (Ethereal) | 1.3 | 6.0 | 5.4 | 190 | 25 | 3 | 29 | Passive: grants +1 vision radius to nearby allies. |
| Treant | Caster | 420 | 14 (Crush) | 6 (Structure) | 1.6 | 2.0 | 2.4 | 240 | 80 | 4 | 42 | Active: *Entangle* — root a target 3 s + regen aura, 90 mana. |

**Identity:** Best vision, stealth openers, and kiting range. The Treant is a hybrid caster/tank with Structure armor (Crush-vulnerable). Squishy outside of the Treant; loses straight-up brawls but controls them.

---

## 8. Cross-Faction Balance Notes

- **Tempo curve:** Ironmaw (fastest) > Thornweald > Valebright ≈ Hollow Court (slowest, attrition). Build times and move speeds encode this directly.
- **Counter web:** Pierce-heavy Thornweald/Valebright archers beat Ironmaw Hide; Valebright Plated beats Edge but folds to Crush siege; Hollow Court Ethereal forces Arcane/Crush from opponents lacking casters.
- **Food economy:** Workers cost 1 Food; Melee/Ranged 2; Casters/Flyers 3; Siege 4. Standard `foodCap` baseline is 90 (see Doc 03), so a maxed army is ~30–40 bodies.
- **Mobile UX implication:** rosters cap at 6 unit archetypes per faction to keep the touch command card legible on a phone screen; selection groups and the radial command menu (`Riftborne.Gameplay`) assume ≤6 production buttons per producer.
- **Data-driven tuning:** every value above lives in a `UnitDefinition` SO; the `DamageMatrixConfig` and the armor constant `k = 0.06` are the only two combat-wide knobs, both Addressable and hot-swappable in playtest builds.

---

*Next: Doc 03 — Economy, Buildings & Production.*
