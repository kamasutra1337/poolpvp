# RIFTBORNE — Heroes, Abilities & Items

> Design + technical blueprint for the hero, ability, and item systems.
> World: **Aethel**, the sundered continent of floating shards after **the Sundering**.
> Engine: Unity 6 (6000.x), C#, URP, Addressables, ScriptableObjects. Phase 3 deliverable.

---

## 1. Hero System Overview

Heroes are persistent, leveling battlefield commanders. Each faction fields **2 heroes** (8 total). A hero occupies **1 Food**, costs **Gold + Mana-to-summon** at the Hero Altar, and revives on death after a timer (revive gold cost scales with level).

### 1.1 Stat Model

| Attribute | Symbol | Combat effect (per point) |
|-----------|--------|---------------------------|
| Strength | STR | +20 max HP, +0.4 HP/s regen, +0.6 melee armor-pierce |
| Agility | AGI | +1 attack-speed rating (1% AS), +0.25 physical armor, +0.5 move-speed rating |
| Intelligence | INT | +12 max Mana, +0.5 Mana/s regen, +0.7 spell power |

- **Primary attribute** adds **+1 attack damage per point** (on top of the effect above).
- **Levels 1..10.** XP from kills (creep/unit/hero) and objectives (capture, destroy, escort). Level-up grants attribute gains (below) + 1 ability point.
- **6-slot inventory**, **Active / Passive / Ultimate** abilities with cooldown, mana cost, and 4 ability ranks (level-1..4 scaling). Ultimate unlocks at hero level 6, ranks at 6/8/10.

### 1.2 XP Curve

| Hero Lvl | 1→2 | 2→3 | 3→4 | 4→5 | 5→6 | 6→7 | 7→8 | 8→9 | 9→10 |
|----------|-----|-----|-----|-----|-----|-----|-----|-----|------|
| XP req | 200 | 320 | 470 | 650 | 880 | 1160 | 1500 | 1920 | 2450 |

Kill XP = `targetLevel * 40 + baseBounty`. Shared in a 600-unit radius (split among allied heroes).

---

## 2. The Eight Heroes

Base stats are at **hero level 1**. Per-level gains apply on each level-up (×9 to reach level 10). Primary attribute in **bold**.

| # | Hero | Faction | Role | STR (base/+lvl) | AGI (base/+lvl) | INT (base/+lvl) | Base HP | Base Mana | Move | Atk Range |
|---|------|---------|------|-----------------|-----------------|-----------------|---------|-----------|------|-----------|
| 1 | **Ser Caldris, the Bulwark** | Valebright Accord | Tank/initiator | **24 / 2.8** | 16 / 1.6 | 14 / 1.4 | 620 | 168 | 290 | 128 (melee) |
| 2 | **Lumira Dawnshield** | Valebright Accord | Support/healer | 18 / 2.0 | 15 / 1.5 | **22 / 2.9** | 500 | 264 | 295 | 575 (ranged) |
| 3 | **Gorruk Skullbreaker** | Ironmaw Clans | Melee carry | **26 / 3.1** | 18 / 1.8 | 12 / 1.0 | 660 | 144 | 300 | 128 (melee) |
| 4 | **Vexa Riftrider** | Ironmaw Clans | Mobile skirmisher | 19 / 2.0 | **24 / 2.9** | 14 / 1.3 | 540 | 168 | 320 | 150 (melee) |
| 5 | **Morwen the Hollow Voice** | Hollow Court | Caster/summoner | 16 / 1.7 | 14 / 1.3 | **25 / 3.2** | 480 | 300 | 290 | 600 (ranged) |
| 6 | **Crypt-Lord Vael** | Hollow Court | Tank/disabler | **25 / 3.0** | 15 / 1.5 | 17 / 1.7 | 640 | 204 | 285 | 128 (melee) |
| 7 | **Sylvaine Thornsong** | Thornweald Covenant | Ranged carry | 17 / 1.8 | **23 / 2.8** | 16 / 1.5 | 520 | 192 | 305 | 600 (ranged) |
| 8 | **Elderoot Briar** | Thornweald Covenant | Control/druid | 20 / 2.3 | 14 / 1.3 | **21 / 2.7** | 560 | 252 | 295 | 128 (melee) |

> **Balance note:** primary-attribute carries (Gorruk, Vexa, Sylvaine) get the steepest primary gain; supports/casters (Lumira, Morwen, Elderoot) trade HP for Mana and spell power. Move-speed rating from AGI is capped at **+30%** effective.

---

## 3. Abilities

Each hero has **3 normal abilities (A1–A3)** + **1 ultimate (Ult)**. Values shown for **rank 1 / 2 / 3 / 4**. Cooldown and mana cost are listed; "spell power" (SP) = `0.7 × INT`, applied where noted. All numbers are tuned for 60 FPS, mobile combat pacing (engagements ~8–20 s).

### 3.1 Ser Caldris (Valebright) — Tank

| Ability | Type | CD (s) | Mana | Effect & scaling (R1/R2/R3/R4) |
|---------|------|--------|------|--------------------------------|
| **Shield Wall** (A1) | Active | 14/13/12/11 | 70 | Damage block shield for 6 s: 120/200/280/360 (+1.0 SP). Block ends early if depleted. |
| **Taunting Roar** (A2) | Active | 16 | 90 | AoE 350 r: forces enemy units to attack Caldris for 2.0/2.5/3.0/3.5 s, -15% their armor. |
| **Iron Resolve** (A3) | Passive | — | — | Gains 4/8/12/16 armor and reflects 10/15/20/25% of melee damage taken. |
| **Aegis of Dawn** (Ult) | Active | 90/80/70 | 160 | Channel 4 s: allies in 500 r take −40/55/70% damage; Caldris immune to CC. |

### 3.2 Lumira Dawnshield (Valebright) — Support

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Mending Light** (A1) | Active | 8 | 60 | Heal target ally for 90/150/210/270 (+1.5 SP) over 0.5 s. |
| **Radiant Bolt** (A2) | Active | 6/5.5/5/4.5 | 45 | 80/120/160/200 (+1.0 SP) magic damage, mini-stun 0.4 s. |
| **Blessing of Vigor** (A3) | Passive | — | — | Allies in 400 r gain +6/10/14/18% attack speed and +0.5/1/1.5/2 HP/s. |
| **Sanctuary** (Ult) | Active | 100/90/80 | 175 | 450 r dome 5 s: heals 40/60/80 HP/s, dispels debuffs on entry. |

### 3.3 Gorruk Skullbreaker (Ironmaw) — Melee Carry

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Crushing Cleave** (A1) | Active | 9/8/7/6 | 55 | Frontal arc: 110/170/230/290 (+1.2×STR/10) physical, 30% splash to nearby. |
| **Bloodthirst** (A2) | Passive | — | — | Lifesteal 12/18/24/30%; on kill, +8% move speed for 4 s (stacks ×3). |
| **Skull Toss** (A3) | Active | 12 | 70 | Ranged 500 r: 90/140/190/240 magic + slow 25% for 1.5/2/2.5/3 s. |
| **Rampage** (Ult) | Active | 80/70/60 | 150 | 8 s: +40/60/80 attack damage, +25% AS, immune to slows; resets A1 CD on kill. |

### 3.4 Vexa Riftrider (Ironmaw) — Skirmisher

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Riftstep** (A1) | Active | 10/9/8/7 | 50 | Blink 450 r; next attack within 3 s deals +60/100/140/180 (+0.8×AGI) bonus. |
| **Twin Fang** (A2) | Active | 7 | 45 | Strike 2 targets: 70/110/150/190 each, applies bleed 20/30/40/50 over 3 s. |
| **Evasion** (A3) | Passive | — | — | 12/16/20/24% chance to dodge; on dodge, +15% AS for 2 s. |
| **Storm of Blades** (Ult) | Active | 75/65/55 | 140 | Spin 4 s in 300 r: 50/75/100 dmg/0.5 s, 40% slow immunity, moves at 100%. |

### 3.5 Morwen the Hollow Voice (Hollow Court) — Caster/Summoner

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Wither** (A1) | Active | 7/6.5/6/5.5 | 60 | 100/160/220/280 (+1.3 SP) magic; −20% healing on target 4 s. |
| **Raise Husk** (A2) | Active | 20/18/16/14 | 90 | Summons 1/1/2/2 Husk minions (HP 150, dmg 18), lasts 30 s, +rank dmg. |
| **Soul Siphon** (A3) | Passive | — | — | Spells return 15/20/25/30% damage as Mana; +5% SP while above 60% Mana. |
| **Blight Nova** (Ult) | Active | 95/85/75 | 180 | 500 r: 200/300/400 (+1.5 SP) over 3 s, spreads blight, −20% enemy armor. |

### 3.6 Crypt-Lord Vael (Hollow Court) — Tank/Disabler

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Grave Chains** (A1) | Active | 12/11/10/9 | 70 | Root single target 1.5/2/2.5/3 s, 60/100/140/180 magic over duration. |
| **Bone Carapace** (A2) | Active | 16 | 80 | Shield 100/170/240/310; while active, attackers take 25/40/55/70 thorns. |
| **Undying** (A3) | Passive | — | — | Below 30% HP, heal 6/9/12/15% max HP/s and +10 armor for 4 s (CD 30 s). |
| **Tomb Quake** (Ult) | Active | 90/80/70 | 165 | 450 r: stun 1.2/1.6/2.0 s + 150/225/300 magic, slows survivors 30%. |

### 3.7 Sylvaine Thornsong (Thornweald) — Ranged Carry

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Piercing Shot** (A1) | Active | 9/8/7/6 | 55 | Line: 120/180/240/300 (+0.9×AGI) physical, pierces all in path. |
| **Thornvolley** (A2) | Active | 11 | 65 | 5 arrows in 300 r cone: 40/65/90/115 each, 50% slow 1 s on hit. |
| **Hunter's Mark** (A3) | Passive | — | — | Attacks stack mark (max 5): each +3/5/7/9% damage taken by target. |
| **Wildfire Quiver** (Ult) | Active | 70/60/50 | 130 | 10 s: attacks gain +30/45/60 splash fire dmg in 200 r; +20% AS. |

### 3.8 Elderoot Briar (Thornweald) — Control/Druid

| Ability | Type | CD (s) | Mana | Effect & scaling |
|---------|------|--------|------|------------------|
| **Entangle** (A1) | Active | 10/9/8/7 | 60 | 300 r AoE root 1.2/1.6/2.0/2.4 s + 50/85/120/155 (+1.0 SP) nature dmg. |
| **Grove's Gift** (A2) | Active | 9 | 55 | Heal allies in 350 r 60/100/140/180 (+1.2 SP); +10% move 3 s. |
| **Bark Skin** (A3) | Passive | — | — | Self + nearby allies gain 5/9/13/17 armor in 300 r; stealth when in foliage. |
| **Summon Treant** (Ult) | Active | 110/100/90 | 200 | Summons Treant (HP 900/1200/1500, dmg 60/80/100, taunt aura), 45 s. |

---

## 4. Item System

Heroes carry up to **6 items** (inventory slots). Items are **dropped, bought, or crafted**, and combine stat bonuses with passive/active effects. Active items respect a global **item-use cooldown of 0.5 s** to prevent macro spam on touch.

### 4.1 Categories

| Category | Slots affected | Behavior |
|----------|----------------|----------|
| **Weapon** | 1 equipped-weapon flag | Boosts attack damage / attack speed / on-hit effects. Only 1 "weapon" passive stacks. |
| **Armor** | any | HP, armor, magic resist, regen. |
| **Artifact** | any | Spell power, mana, cooldown reduction, unique actives. |
| **Consumable** | any (stackable ×5) | One-shot use, then consumed. Potions, scrolls, wards. |

### 4.2 Example Items (12)

| Item | Category | Cost (G/W) | Stats | Effect |
|------|----------|-----------|-------|--------|
| Riftsteel Blade | Weapon | 900 / 150 | +28 atk dmg | +15% cleave splash on melee hits |
| Stormfang Edge | Weapon | 1300 / 0 | +20 atk, +25% AS | On-hit: 5% chance 60 chain-lightning |
| Bulwark Plate | Armor | 800 / 200 | +250 HP, +8 armor | Active: 200 shield for 4 s (CD 40 s) |
| Wardmail Cloak | Armor | 650 / 100 | +20% magic resist | Block first debuff every 15 s |
| Verdant Band | Armor | 500 / 80 | +150 HP, +4 HP/s | +10% healing received |
| Mana Locket | Artifact | 700 / 0 | +180 Mana, +1.5 Mana/s | +8% spell power |
| Sundering Orb | Artifact | 1500 / 0 | +60 spell power | Active: 250 magic nuke, 600 r (CD 20 s) |
| Chrono Sigil | Artifact | 1100 / 120 | −15% cooldowns | +5% move speed |
| Soulbinder Idol | Artifact | 1200 / 0 | +40 SP, +120 Mana | Spells lifesteal 10% of damage |
| Greater Heal Potion | Consumable | 150 / 0 | — | Restore 300 HP over 4 s |
| Mana Draught | Consumable | 120 / 0 | — | Restore 200 Mana over 4 s |
| Sentinel Ward | Consumable | 90 / 0 | — | Reveal 700 r for 90 s (placeable) |

> **Recipe example:** *Stormfang Edge* = Riftsteel Blade + Mana Locket + 400 G (combines at shop or via inventory craft when both held).

### 4.3 Drop Sources & Shop

- **Neutral camps / Riftbeasts:** tiered loot tables (Common 60% / Rare 30% / Epic 10%); boss shards drop guaranteed Epic artifact.
- **Building rewards:** destroying enemy Hero Altar / objective drops a random Rare.
- **Shop (Hero Altar + Outpost):** buy with Gold/Wood; remote-buy from anywhere, courier auto-delivers (mobile QoL). Consumables restock per match-minute.
- **Selling:** refunds 50% Gold within 10 s of purchase, 35% thereafter.

---

## 5. ScriptableObject Schema

Authoring data lives in **Riftborne.Units** (definitions) and is loaded via **Addressables**. All definitions are immutable assets referenced by `AssetReference`; runtime state is held in separate components (per coding-style: never mutate the SO).

### 5.1 `HeroDefinition` (extends `UnitDefinition`)

```csharp
[CreateAssetMenu(menuName = "Riftborne/Hero Definition")]
public sealed class HeroDefinition : UnitDefinition
{
    public string HeroId;                 // stable key, e.g. "valebright.caldris"
    public Faction Faction;               // enum: Valebright, Ironmaw, Hollow, Thornweald
    public PrimaryAttribute Primary;      // Str | Agi | Int

    [Header("Base @ Lvl 1")]
    public int BaseStrength, BaseAgility, BaseIntelligence;

    [Header("Per-Level Gains")]
    public float StrPerLevel, AgiPerLevel, IntPerLevel;

    [Header("Vitals")]
    public int BaseHp, BaseMana;
    public float MoveSpeed, AttackRange, BaseAttackTime;

    [Header("Economy")]
    public int SummonGold, FoodCost;      // FoodCost = 1
    public ReviveCurve ReviveCostByLevel;

    [Header("Abilities (3 normal + 1 ultimate)")]
    public AbilityDefinition[] Abilities; // length 4; [3] = ultimate

    public AssetReference Portrait;       // Addressables
    public AssetReference ModelPrefab;
}
```

### 5.2 `AbilityDefinition`

```csharp
[CreateAssetMenu(menuName = "Riftborne/Ability Definition")]
public sealed class AbilityDefinition : ScriptableObject
{
    public string AbilityId;
    public AbilityKind Kind;              // Active | Passive | Ultimate
    public TargetingMode Targeting;       // None | Unit | Point | Vector | Self
    public int MaxRank;                   // 4 normal, 3 ultimate
    public int[] UnlockLevels;            // e.g. {1,2,3,4} or {6,8,10}

    [Header("Cost (per rank)")]
    public float[] CooldownByRank;        // seconds
    public int[] ManaCostByRank;

    [Header("Scaling (per rank)")]
    public float[] PrimaryValues;         // damage/heal/shield base
    public float[] DurationByRank;        // CC/buff seconds
    public ScalingTerm[] AttributeScaling;// e.g. {Int, 1.3f} → +1.3×SP

    public float Range, Radius;
    public AssetReference Vfx, Sfx, Icon;  // VFX/SFX via Addressables
    public string TooltipKey;              // localization id
}
```

### 5.3 `ItemDefinition`

```csharp
[CreateAssetMenu(menuName = "Riftborne/Item Definition")]
public sealed class ItemDefinition : ScriptableObject
{
    public string ItemId;
    public ItemCategory Category;          // Weapon | Armor | Artifact | Consumable
    public Rarity Rarity;                  // Common | Rare | Epic
    public int GoldCost, WoodCost, SellRefund;
    public int MaxStack;                   // 1 for gear, 5 for consumables

    [Header("Stat Modifiers")]
    public StatModifier[] Modifiers;       // {StatType, flat, percent}

    [Header("Effect")]
    public ItemEffectType EffectType;      // None | OnHit | Active | Aura | Consume
    public float ActiveCooldown;
    public AbilityDefinition GrantedActive;// optional active effect

    public ItemDefinition[] Recipe;        // components for crafting (nullable)
    public AssetReference Icon, EquipVfx;
}
```

### 5.4 Data Flow

1. **Authoring:** designers create `*.asset` SOs; validated by an editor `HeroValidator` (array-length, rank-count, non-null VFX).
2. **Registration:** on bootstrap, **Riftborne.App** installer registers all definitions into `UnitRegistry` (Riftborne.Core) keyed by `HeroId` / `ItemId`.
3. **Runtime:** `HeroFactory` (Riftborne.Units) spawns a `Hero` (extends `Unit`) + `HeroStats`, `AbilityBook`, and `Inventory` components — all **runtime-mutable**, referencing the immutable SO. Level-ups and item pickups raise events on the **EventBus** (Riftborne.Core); UI/HUD subscribe.
4. **Multiplayer:** Photon Fusion replicates `HeroStats` networked properties (level, HP, mana, item IDs, ability ranks) with host authority; abilities fire via input commands (Riftborne.Gameplay) validated server-side.

---

## 6. Balance & Mobile Notes

- **Touch-first casting:** point/vector abilities use tap-to-target then drag-to-aim with a confirmation ring; auto-cast toggle for passives-adjacent actives.
- **Readability:** max 4 ability buttons + 6 item buttons on HUD; long-press shows tooltip without firing.
- **Thermal/battery:** ability VFX use pooled particle systems (Core pooling); ultimates capped to 1 simultaneous full-quality effect per faction on low-tier devices.
- **Tuning loop:** all values exposed in SOs for live balance; no hardcoded magic numbers in systems (per coding-style). Target TTK on a hero: ~6–10 s under focus, allowing counterplay via Shield Wall / Bone Carapace / Sanctuary.
