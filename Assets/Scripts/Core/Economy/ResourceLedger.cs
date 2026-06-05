using System.Collections.Generic;
using Riftborne.Core.Events;
using UnityEngine;

namespace Riftborne.Core.Economy
{
    /// <summary>
    /// Default <see cref="IResourceLedger"/>. Holds a mutable balance per player and
    /// broadcasts <see cref="ResourceChangedEvent"/>/<see cref="PopulationCapChangedEvent"/>
    /// on every mutation so UI/AI react without polling.
    /// </summary>
    public sealed class ResourceLedger : IResourceLedger
    {
        private sealed class Balance
        {
            public int Gold;
            public int Wood;
            public int FoodUsed;
            public int FoodCap;
        }

        private readonly Dictionary<int, Balance> _balances = new();
        private readonly Dictionary<int, float> _gatherMultipliers = new();
        private readonly IEventBus _eventBus;

        public ResourceLedger(IEventBus eventBus) => _eventBus = eventBus;

        /// <summary>
        /// Per-player multiplier applied to credited (gathered) resources. The AI's difficulty
        /// "resource bonus" handicap — multiplies legitimately gathered income, never free-mints.
        /// </summary>
        public void SetGatherMultiplier(int ownerId, float multiplier)
            => _gatherMultipliers[ownerId] = Mathf.Max(0f, multiplier);

        public void RegisterPlayer(int ownerId, int gold, int wood, int foodCap)
        {
            _balances[ownerId] = new Balance { Gold = gold, Wood = wood, FoodUsed = 0, FoodCap = foodCap };
            PublishResources(ownerId);
            PublishPopulation(ownerId);
        }

        public bool IsRegistered(int ownerId) => _balances.ContainsKey(ownerId);

        public ResourceSnapshot Get(int ownerId)
        {
            Balance b = Require(ownerId);
            return new ResourceSnapshot(b.Gold, b.Wood, b.FoodUsed, b.FoodCap);
        }

        public bool CanAfford(int ownerId, in ResourceCost cost)
        {
            Balance b = Require(ownerId);
            return b.Gold >= cost.gold
                && b.Wood >= cost.wood
                && b.FoodUsed + cost.food <= b.FoodCap;
        }

        public bool TrySpend(int ownerId, in ResourceCost cost)
        {
            if (!CanAfford(ownerId, cost)) return false;

            Balance b = Require(ownerId);
            b.Gold -= cost.gold;
            b.Wood -= cost.wood;
            b.FoodUsed += cost.food;

            PublishResources(ownerId);
            if (cost.food != 0) PublishPopulation(ownerId);
            return true;
        }

        public void Refund(int ownerId, in ResourceCost cost)
        {
            Balance b = Require(ownerId);
            b.Gold += cost.gold;
            b.Wood += cost.wood;
            b.FoodUsed = Mathf.Max(0, b.FoodUsed - cost.food);

            PublishResources(ownerId);
            if (cost.food != 0) PublishPopulation(ownerId);
        }

        public void Add(int ownerId, ResourceType type, int amount)
        {
            if (amount == 0) return;
            if (_gatherMultipliers.TryGetValue(ownerId, out float mult) && mult != 1f)
                amount = Mathf.Max(0, Mathf.RoundToInt(amount * mult));
            if (amount == 0) return;

            Balance b = Require(ownerId);
            if (type == ResourceType.Gold) b.Gold += amount;
            else b.Wood += amount;
            PublishResources(ownerId);
        }

        public void AddFoodCap(int ownerId, int delta)
        {
            if (delta == 0) return;
            Balance b = Require(ownerId);
            b.FoodCap = Mathf.Max(0, b.FoodCap + delta);
            PublishResources(ownerId);
            PublishPopulation(ownerId);
        }

        public void ConsumeFood(int ownerId, int food)
        {
            if (food == 0) return;
            Balance b = Require(ownerId);
            b.FoodUsed = Mathf.Max(0, b.FoodUsed + food);
            PublishResources(ownerId);
            PublishPopulation(ownerId);
        }

        public void ReleaseFood(int ownerId, int food)
        {
            if (food == 0) return;
            Balance b = Require(ownerId);
            b.FoodUsed = Mathf.Max(0, b.FoodUsed - food);
            PublishResources(ownerId);
            PublishPopulation(ownerId);
        }

        private Balance Require(int ownerId)
        {
            if (!_balances.TryGetValue(ownerId, out Balance b))
            {
                b = new Balance();
                _balances[ownerId] = b;
                Debug.LogWarning($"[ResourceLedger] Player {ownerId} was not registered; created an empty balance.");
            }
            return b;
        }

        private void PublishResources(int ownerId)
        {
            Balance b = _balances[ownerId];
            _eventBus.Publish(new ResourceChangedEvent(ownerId,
                new ResourceSnapshot(b.Gold, b.Wood, b.FoodUsed, b.FoodCap)));
        }

        private void PublishPopulation(int ownerId)
        {
            Balance b = _balances[ownerId];
            _eventBus.Publish(new PopulationCapChangedEvent(ownerId, b.FoodUsed, b.FoodCap));
        }
    }
}
