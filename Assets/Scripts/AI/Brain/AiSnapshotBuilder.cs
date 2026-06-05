using Riftborne.Core.Common;
using Riftborne.Core.Contracts;
using Riftborne.Core.Economy;
using Riftborne.Core.Units;
using Riftborne.Gameplay.Buildings;
using Riftborne.Units;
using Riftborne.Units.Combat;
using Riftborne.Units.Economy;
using UnityEngine;

namespace Riftborne.AI.Brain
{
    /// <summary>Rebuilds an <see cref="AiWorldSnapshot"/> from the live registry + ledger for one owner.</summary>
    public sealed class AiSnapshotBuilder
    {
        private readonly UnitRegistry _registry;
        private readonly IResourceLedger _ledger;

        public AiSnapshotBuilder(UnitRegistry registry, IResourceLedger ledger)
        {
            _registry = registry;
            _ledger = ledger;
        }

        public void Build(AiWorldSnapshot snapshot, int ownerId, Vector3 basePosition)
        {
            snapshot.Clear();
            snapshot.OwnerId = ownerId;
            snapshot.Resources = _ledger.Get(ownerId);

            float nearestBuildingSqr = float.MaxValue;
            float nearestAnySqr = float.MaxValue;
            Vector3 enemyBuildingPos = basePosition;
            Vector3 enemyAnyPos = basePosition;

            var all = _registry.All;
            for (int i = 0; i < all.Count; i++)
            {
                ISelectable s = all[i];
                Transform t = s.Transform;
                int owner = s.OwnerId;

                if (owner == ownerId)
                {
                    ClassifyOwn(snapshot, t);
                    continue;
                }
                if (owner == PlayerConstants.NeutralId) continue;

                if (t.TryGetComponent(out IDamageable enemy) && enemy.IsAlive)
                {
                    snapshot.Enemies.Add(enemy);
                    float sqr = (t.position - basePosition).sqrMagnitude;
                    if (t.TryGetComponent(out Building _) && sqr < nearestBuildingSqr)
                    {
                        nearestBuildingSqr = sqr;
                        enemyBuildingPos = t.position;
                    }
                    if (sqr < nearestAnySqr)
                    {
                        nearestAnySqr = sqr;
                        enemyAnyPos = t.position;
                    }
                }
            }

            if (nearestBuildingSqr < float.MaxValue)
            {
                snapshot.HasEnemy = true;
                snapshot.EnemyTarget = enemyBuildingPos;
            }
            else if (nearestAnySqr < float.MaxValue)
            {
                snapshot.HasEnemy = true;
                snapshot.EnemyTarget = enemyAnyPos;
            }
        }

        private static void ClassifyOwn(AiWorldSnapshot snapshot, Transform t)
        {
            if (t.TryGetComponent(out Building building))
            {
                snapshot.Buildings.Add(building);
                if (building.IsOperational && t.TryGetComponent(out ProductionComponent production))
                    snapshot.Production.Add(production);
                return;
            }

            if (t.TryGetComponent(out Harvester harvester))
            {
                if (t.TryGetComponent(out Unit worker)) snapshot.Workers.Add(worker);
                if (!harvester.IsHarvesting) snapshot.IdleWorkers.Add(harvester);
                return;
            }

            if (t.TryGetComponent(out AttackComponent attacker))
                snapshot.Army.Add(attacker);
        }
    }
}
