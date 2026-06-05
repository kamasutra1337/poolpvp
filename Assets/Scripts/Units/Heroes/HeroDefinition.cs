using Riftborne.Units.Abilities;
using UnityEngine;

namespace Riftborne.Units.Heroes
{
    /// <summary>
    /// A hero blueprint: a <see cref="UnitDefinition"/> plus attributes, per-level gains, and
    /// the ability set. Vitals/damage come from attributes at runtime (see HeroStats), so the
    /// inherited maxHealth/damage fields act as fallbacks only.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Hero Definition", fileName = "HeroDefinition")]
    public sealed class HeroDefinition : UnitDefinition
    {
        [Header("Hero Identity")]
        public string heroId = "faction.hero";
        public Faction faction = Faction.Neutral;
        public HeroAttribute primaryAttribute = HeroAttribute.Strength;

        [Header("Base Attributes @ Lvl 1")]
        public int baseStrength = 20;
        public int baseAgility = 16;
        public int baseIntelligence = 16;

        [Header("Per-Level Gains")]
        public float strPerLevel = 2.5f;
        public float agiPerLevel = 1.6f;
        public float intPerLevel = 1.8f;

        [Header("Hero Vitals")]
        public int baseHp = 550;
        public int baseMana = 200;
        public float baseManaRegen = 1f;

        [Header("Abilities (index 3 = ultimate)")]
        public AbilityDefinition[] abilities;

        [Header("Summon")]
        public int summonGold = 425;
    }
}
