using Riftborne.Core.Combat;
using UnityEngine;

namespace Riftborne.Core.Contracts
{
    /// <summary>
    /// Anything that can take damage and die (units, heroes, buildings). Lives in Core so
    /// attackers in Units and buildings in Gameplay interact through one contract.
    /// </summary>
    public interface IDamageable
    {
        int OwnerId { get; }
        bool IsAlive { get; }
        Transform Transform { get; }
        void TakeDamage(in DamageInfo info);
    }
}
