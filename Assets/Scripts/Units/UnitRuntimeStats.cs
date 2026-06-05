using Riftborne.Core.Combat;
using UnityEngine;

namespace Riftborne.Units
{
    /// <summary>
    /// Mutable per-instance combat state, seeded from an immutable <see cref="UnitDefinition"/>.
    /// Keeps the ScriptableObject read-only (definitions are shared assets — never mutate them).
    /// Derived stats are recomputed by heroes/items via <see cref="SetCombatStats"/>.
    /// </summary>
    public sealed class UnitRuntimeStats
    {
        // Diminishing-returns armor curve: 1 point ≈ 5.66% reduction, never reaching 100%.
        private const float ArmorCoefficient = 0.06f;

        public float MaxHealth { get; private set; }
        public float Health { get; private set; }
        public float Damage { get; private set; }
        public float Armor { get; private set; }
        /// <summary>Fractional magic mitigation, 0..0.9.</summary>
        public float MagicResist { get; private set; }
        public float AttackSpeed { get; private set; }
        public float AttackRange { get; private set; }
        public float Shield { get; private set; }

        public bool IsAlive => Health > 0f;
        public float HealthNormalized => MaxHealth > 0f ? Health / MaxHealth : 0f;

        public UnitRuntimeStats(UnitDefinition definition)
        {
            MaxHealth = definition.maxHealth;
            Health = definition.maxHealth;
            Damage = definition.damage;
            Armor = definition.armor;
            MagicResist = 0f;
            AttackSpeed = definition.attackSpeed;
            AttackRange = definition.attackRange;
        }

        /// <summary>
        /// Recomputes derived combat stats (heroes on level-up, item equip/unequip).
        /// Current Health follows MaxHealth deltas so leveling heals the gain.
        /// </summary>
        /// <param name="healOnIncrease">
        /// True only for level-ups (heals the gained MaxHealth). False for item/passive recompute,
        /// so equipping +HP gear does not grant a free heal (it would be exploitable on re-equip).
        /// </param>
        public void SetCombatStats(float maxHealth, float damage, float armor, float magicResist,
            float attackSpeed, float attackRange, bool healOnIncrease = false)
        {
            float delta = maxHealth - MaxHealth;
            MaxHealth = Mathf.Max(1f, maxHealth);
            Damage = Mathf.Max(0f, damage);
            Armor = armor;
            MagicResist = Mathf.Clamp(magicResist, 0f, 0.9f);
            AttackSpeed = Mathf.Max(0.01f, attackSpeed);
            AttackRange = Mathf.Max(0f, attackRange);

            Health = healOnIncrease && delta > 0f
                ? Mathf.Min(Health + delta, MaxHealth)
                : Mathf.Min(Health, MaxHealth);
        }

        /// <summary>Applies type-aware, shield-absorbed damage. Returns the amount removed from health.</summary>
        public float ApplyDamage(in DamageInfo info)
        {
            if (info.Amount <= 0f || !IsAlive) return 0f;

            float effective = info.Type switch
            {
                DamageType.Physical => info.Amount * (1f - PhysicalReduction(Armor)),
                DamageType.Magic => info.Amount * (1f - MagicResist),
                _ => info.Amount // Pure
            };

            if (Shield > 0f)
            {
                float absorbed = Mathf.Min(Shield, effective);
                Shield -= absorbed;
                effective -= absorbed;
            }

            float before = Health;
            Health = Mathf.Max(0f, Health - effective);
            return before - Health;
        }

        public void AddShield(float amount) => Shield = Mathf.Max(0f, Shield + Mathf.Max(0f, amount));

        public void Heal(float amount) => Health = Mathf.Min(MaxHealth, Health + Mathf.Max(0f, amount));

        public void Kill() => Health = 0f;

        private static float PhysicalReduction(float armor)
        {
            if (armor <= 0f) return 0f;
            float a = ArmorCoefficient * armor;
            return a / (1f + a);
        }
    }
}
