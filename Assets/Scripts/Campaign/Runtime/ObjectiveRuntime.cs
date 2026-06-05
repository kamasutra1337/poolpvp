using Riftborne.Campaign.Data;
using Riftborne.Core.Contracts;
using Riftborne.Core.Economy;
using Riftborne.Core.Units;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.Campaign.Runtime
{
    /// <summary>Runtime tracker for one objective. Evaluated at a low cadence (not per frame).</summary>
    public sealed class ObjectiveRuntime
    {
        public ObjectiveDefinition Definition { get; }
        public ObjectiveState State { get; private set; } = ObjectiveState.Active;
        public bool IsOptional => Definition.optional;

        private bool _sawTargets;

        public ObjectiveRuntime(ObjectiveDefinition definition) => Definition = definition;

        public void Fail()
        {
            if (State == ObjectiveState.Active) State = ObjectiveState.Failed;
        }

        /// <summary>Re-evaluates; returns true if the state changed this call.</summary>
        public bool Evaluate(UnitRegistry registry, IResourceLedger ledger, float elapsedSeconds, int playerOwnerId)
        {
            if (State != ObjectiveState.Active) return false;

            bool complete = Definition.kind switch
            {
                ObjectiveKind.Survive => elapsedSeconds >= Definition.durationSeconds,
                ObjectiveKind.CollectGold => ledger.IsRegistered(playerOwnerId)
                    && ledger.Get(playerOwnerId).Gold >= Definition.goldAmount,
                ObjectiveKind.ReachLocation => CheckReach(registry, playerOwnerId),
                ObjectiveKind.DestroyAllEnemies => CheckDestroyed(registry),
                _ => false
            };

            if (!complete) return false;
            State = ObjectiveState.Completed;
            return true;
        }

        private bool CheckReach(UnitRegistry registry, int playerOwnerId)
        {
            float sqr = Definition.radius * Definition.radius;
            var all = registry.All;
            for (int i = 0; i < all.Count; i++)
            {
                ISelectable s = all[i];
                if (s.OwnerId != playerOwnerId) continue;
                if (Definition.heroOnly && !(s.Transform.TryGetComponent(out Unit u) && u.IsHero)) continue;
                if ((s.Transform.position - Definition.location).sqrMagnitude <= sqr) return true;
            }
            return false;
        }

        private bool CheckDestroyed(UnitRegistry registry)
        {
            var all = registry.All;
            for (int i = 0; i < all.Count; i++)
            {
                if (all[i] is IDamageable d && d.OwnerId == Definition.targetOwnerId && d.IsAlive)
                {
                    _sawTargets = true;
                    return false; // a target still lives
                }
            }
            // Complete only once at least one target existed (so an empty scene doesn't auto-win).
            return _sawTargets;
        }
    }
}
