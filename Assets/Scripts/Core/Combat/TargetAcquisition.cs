using Riftborne.Core.Contracts;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Core.Combat
{
    /// <summary>
    /// Shared enemy-acquisition over the <see cref="UnitRegistry"/>. Used by both unit
    /// auto-attack (Units) and tower weapons (Gameplay) so the logic lives in one place.
    /// </summary>
    public static class TargetAcquisition
    {
        public static IDamageable FindNearestEnemy(UnitRegistry registry, int ownerId, Vector3 from, float range)
        {
            IDamageable best = null;
            float bestSqr = range * range;

            var all = registry.All;
            for (int i = 0; i < all.Count; i++)
            {
                if (all[i] is not IDamageable d) continue;
                if (d.OwnerId == ownerId || !d.IsAlive) continue;

                float sqr = (d.Transform.position - from).sqrMagnitude;
                if (sqr <= bestSqr)
                {
                    bestSqr = sqr;
                    best = d;
                }
            }
            return best;
        }
    }
}
