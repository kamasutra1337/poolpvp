using Riftborne.Core.Combat;
using Riftborne.Core.Contracts;
using Riftborne.Core.Pooling;
using Riftborne.Core.Units;
using Riftborne.Units.Heroes;
using UnityEngine;

namespace Riftborne.Units.Abilities
{
    /// <summary>
    /// Applies an ability's effect (damage / heal / shield), single-target or AoE, and spawns
    /// pooled VFX. Shared by hero abilities (<see cref="AbilityBook"/>) and active items.
    /// </summary>
    public static class AbilityResolver
    {
        private const float VfxLifetimeSeconds = 2f;

        // Reused on the main thread to avoid per-cast allocation when snapshotting AoE targets.
        private static readonly System.Collections.Generic.List<IDamageable> DamageBuffer = new();

        public static void Execute(AbilityDefinition def, int rank, Hero caster,
            IDamageable targetUnit, Vector3 point, UnitRegistry registry, IObjectPool pool)
        {
            if (def == null || caster == null) return;

            float value = def.BaseValue(rank) + caster.AttributeValue(def.scaling.attribute) * def.scaling.factor;
            Vector3 center = ResolveCenter(def, caster, targetUnit, point);

            SpawnVfx(def, center, pool);

            switch (def.effect)
            {
                case AbilityEffectKind.Damage: ApplyDamage(def, value, caster, targetUnit, center, registry); break;
                case AbilityEffectKind.Heal: ApplyToAllies(def, value, caster, targetUnit, center, registry, heal: true); break;
                case AbilityEffectKind.Shield: ApplyToAllies(def, value, caster, targetUnit, center, registry, heal: false); break;
            }
        }

        private static Vector3 ResolveCenter(AbilityDefinition def, Hero caster, IDamageable targetUnit, Vector3 point)
        {
            return def.targeting switch
            {
                TargetingMode.Point => point,
                TargetingMode.Unit => targetUnit != null ? targetUnit.Transform.position : caster.transform.position,
                _ => caster.transform.position
            };
        }

        private static void ApplyDamage(AbilityDefinition def, float value, Hero caster,
            IDamageable targetUnit, Vector3 center, UnitRegistry registry)
        {
            var packet = new DamageInfo(value, def.damageType, caster.Unit.Id, caster.OwnerId);

            if (def.radius > 0f)
            {
                // Snapshot first: a lethal hit despawns the victim synchronously (UnitDiedEvent ->
                // CombatDeathService -> UnitFactory.Despawn -> registry.Unregister), which would
                // mutate registry.All and cause an index loop to skip the next target.
                float sqr = def.radius * def.radius;
                var all = registry.All;
                DamageBuffer.Clear();
                for (int i = 0; i < all.Count; i++)
                {
                    if (all[i] is not IDamageable d) continue;
                    if (d.OwnerId == caster.OwnerId || !d.IsAlive) continue;
                    if ((d.Transform.position - center).sqrMagnitude <= sqr)
                        DamageBuffer.Add(d);
                }

                for (int i = 0; i < DamageBuffer.Count; i++)
                    if (DamageBuffer[i].IsAlive)
                        DamageBuffer[i].TakeDamage(packet);
                DamageBuffer.Clear();
            }
            else if (targetUnit != null && targetUnit.OwnerId != caster.OwnerId && targetUnit.IsAlive)
            {
                targetUnit.TakeDamage(packet);
            }
        }

        private static void ApplyToAllies(AbilityDefinition def, float value, Hero caster,
            IDamageable targetUnit, Vector3 center, UnitRegistry registry, bool heal)
        {
            if (def.radius > 0f)
            {
                float sqr = def.radius * def.radius;
                var all = registry.All;
                for (int i = 0; i < all.Count; i++)
                {
                    if (all[i] is not Unit u || u.OwnerId != caster.OwnerId || !u.IsAlive) continue;
                    if ((u.transform.position - center).sqrMagnitude <= sqr)
                        ApplyAlly(u, value, heal);
                }
                return;
            }

            Unit single = def.targeting == TargetingMode.Self ? caster.Unit : targetUnit as Unit;
            if (single != null && single.OwnerId == caster.OwnerId && single.IsAlive)
                ApplyAlly(single, value, heal);
        }

        private static void ApplyAlly(Unit unit, float value, bool heal)
        {
            if (heal) unit.Stats.Heal(value);
            else unit.Stats.AddShield(value);
        }

        private static void SpawnVfx(AbilityDefinition def, Vector3 center, IObjectPool pool)
        {
            if (def.vfxPrefab == null || pool == null) return;
            GameObject vfx = pool.Get(def.vfxPrefab, center, Quaternion.identity);
            if (!vfx.TryGetComponent(out TimedRelease release))
                release = vfx.AddComponent<TimedRelease>();
            release.Begin(pool, VfxLifetimeSeconds);
        }
    }
}
