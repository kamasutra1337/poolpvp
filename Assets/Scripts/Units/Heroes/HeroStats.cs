using Riftborne.Units.Items;
using UnityEngine;

namespace Riftborne.Units.Heroes
{
    /// <summary>The fully-resolved combat stats of a hero at a given level with items/passives.</summary>
    public readonly struct HeroDerivedStats
    {
        public readonly float Strength, Agility, Intelligence;
        public readonly float MaxHealth, MaxMana;
        public readonly float Damage, Armor, MagicResist, AttackSpeed, AttackRange;
        public readonly float SpellPower, HpRegen, ManaRegen;

        public HeroDerivedStats(float str, float agi, float intel, float maxHp, float maxMana,
            float damage, float armor, float magicResist, float attackSpeed, float attackRange,
            float spellPower, float hpRegen, float manaRegen)
        {
            Strength = str; Agility = agi; Intelligence = intel;
            MaxHealth = maxHp; MaxMana = maxMana;
            Damage = damage; Armor = armor; MagicResist = magicResist;
            AttackSpeed = attackSpeed; AttackRange = attackRange;
            SpellPower = spellPower; HpRegen = hpRegen; ManaRegen = manaRegen;
        }
    }

    /// <summary>
    /// Computes derived hero stats from attributes (per the canon stat model) and the combined
    /// item/passive <see cref="StatBundle"/>. Pure — never mutates the SO.
    /// </summary>
    public static class HeroStats
    {
        // Per-attribute coefficients (canon §1.1).
        private const float HpPerStr = 20f;
        private const float HpRegenPerStr = 0.4f;
        private const float ArmorPerAgi = 0.25f;
        private const float AttackSpeedPerAgi = 0.01f; // +1% AS per AGI point
        private const float ManaPerInt = 12f;
        private const float ManaRegenPerInt = 0.5f;
        private const float SpellPowerPerInt = 0.7f;

        public static HeroDerivedStats Compute(HeroDefinition def, int level, StatBundle bundle)
        {
            int steps = Mathf.Max(0, level - 1);
            float str = def.baseStrength + def.strPerLevel * steps;
            float agi = def.baseAgility + def.agiPerLevel * steps;
            float intel = def.baseIntelligence + def.intPerLevel * steps;

            float primary = def.primaryAttribute switch
            {
                HeroAttribute.Strength => str,
                HeroAttribute.Agility => agi,
                _ => intel
            };

            float maxHp = bundle.Apply(StatType.MaxHealth, def.baseHp + HpPerStr * str);
            float maxMana = bundle.Apply(StatType.MaxMana, def.baseMana + ManaPerInt * intel);
            float damage = bundle.Apply(StatType.AttackDamage, def.damage + primary); // +1 dmg / primary point
            float armor = bundle.Apply(StatType.Armor, def.armor + ArmorPerAgi * agi);
            float magicResist = bundle.Apply(StatType.MagicResist, 0f);
            float attackSpeed = bundle.Apply(StatType.AttackSpeed, def.attackSpeed * (1f + AttackSpeedPerAgi * agi));
            float spellPower = bundle.Apply(StatType.SpellPower, SpellPowerPerInt * intel);
            float hpRegen = bundle.Apply(StatType.HpRegen, HpRegenPerStr * str);
            float manaRegen = bundle.Apply(StatType.ManaRegen, def.baseManaRegen + ManaRegenPerInt * intel);

            return new HeroDerivedStats(str, agi, intel, maxHp, maxMana, damage, armor,
                magicResist, attackSpeed, def.attackRange, spellPower, hpRegen, manaRegen);
        }
    }
}
