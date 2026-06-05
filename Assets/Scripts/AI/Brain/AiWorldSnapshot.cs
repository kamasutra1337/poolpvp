using System.Collections.Generic;
using Riftborne.Core.Contracts;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Buildings;
using Riftborne.Units;
using Riftborne.Units.Combat;
using Riftborne.Units.Economy;
using UnityEngine;

namespace Riftborne.AI.Brain
{
    /// <summary>
    /// One AI player's world view for a tick. Reused (cleared) each rebuild to avoid GC —
    /// the lists are scanned once per brain tick (4 Hz), not per frame.
    /// </summary>
    public sealed class AiWorldSnapshot
    {
        public int OwnerId;
        public ResourceSnapshot Resources;

        public readonly List<Unit> Workers = new();
        public readonly List<Harvester> IdleWorkers = new();
        public readonly List<AttackComponent> Army = new();
        public readonly List<Building> Buildings = new();
        public readonly List<ProductionComponent> Production = new();
        public readonly List<IDamageable> Enemies = new();

        public bool HasEnemy;
        public Vector3 EnemyTarget; // nearest enemy (buildings preferred) to the AI base

        public void Clear()
        {
            Workers.Clear();
            IdleWorkers.Clear();
            Army.Clear();
            Buildings.Clear();
            Production.Clear();
            Enemies.Clear();
            HasEnemy = false;
        }
    }
}
