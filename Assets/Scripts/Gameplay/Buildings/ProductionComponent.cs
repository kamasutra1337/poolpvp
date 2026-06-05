using System.Collections.Generic;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.Gameplay.Buildings
{
    /// <summary>
    /// FIFO training queue on a building. Gold/Wood are paid (and refunded on cancel) at
    /// enqueue time; Food is NOT reserved on the ledger — it is consumed when the unit
    /// actually spawns (see <see cref="UnitFactory"/>). To respect the Food cap, the queue
    /// counts its own pending Food against current availability before accepting an order.
    ///
    /// Queue indexing for <see cref="IProductionQueue"/>: index 0 = the item currently
    /// training; index 1..N = waiting items in FIFO order.
    /// </summary>
    [RequireComponent(typeof(Building))]
    [DisallowMultipleComponent]
    public sealed class ProductionComponent : MonoBehaviour, IInjectable, IProductionQueue
    {
        [SerializeField] private int capacity = 7;
        [Tooltip("Default spawn offset in local space if no rally point is set.")]
        [SerializeField] private Vector3 spawnOffset = new Vector3(0f, 0f, -2.5f);
        [SerializeField] private Transform defaultRallyPoint;

        private Building _building;
        private UnitFactory _factory;
        private IResourceLedger _ledger;

        private readonly Queue<UnitDefinition> _queue = new();
        private UnitDefinition _active;
        private float _activeTimer;
        private float _activeTotal;
        private Vector3 _rally;
        private bool _hasRally;

        public int Count => _queue.Count + (_active != null ? 1 : 0);
        public int Capacity => capacity;
        public float ActiveProgress01 =>
            _active != null && _activeTotal > 0f ? 1f - (_activeTimer / _activeTotal) : 0f;

        private void Awake() => _building = GetComponent<Building>();

        public void Inject(IServiceContainer container)
        {
            _factory = container.Resolve<UnitFactory>();
            _ledger = container.Resolve<IResourceLedger>();
        }

        public bool CanProduce(UnitDefinition def)
        {
            if (def == null || !_building.IsOperational || Count >= capacity) return false;
            if (!Produces(def)) return false;

            // Food: living units + everything already queued must leave room for this one.
            int available = _ledger.Get(_building.OwnerId).FoodAvailable;
            return available - PendingFood() >= def.foodCost;
        }

        /// <summary>True if this building's roster includes the unit (ignores capacity/cost/food).</summary>
        public bool Produces(UnitDefinition def)
        {
            if (def == null) return false;
            var producible = _building.Definition.producibleUnits;
            return producible == null || producible.Count == 0 || producible.Contains(def);
        }

        /// <summary>Queues a unit if allowed and affordable; pays Gold/Wood up front.</summary>
        public bool TryQueue(UnitDefinition def)
        {
            if (!CanProduce(def)) return false;

            var cost = new ResourceCost(def.goldCost, def.woodCost, 0); // Food consumed at spawn
            if (!_ledger.TrySpend(_building.OwnerId, cost)) return false;

            _queue.Enqueue(def);
            return true;
        }

        public void SetRallyPoint(Vector3 point)
        {
            _rally = point;
            _hasRally = true;
        }

        public void CancelActive()
        {
            if (_active == null) return;
            Refund(_active);
            _active = null;
        }

        /// <summary>Cancels the item at index (0 = active, 1..N = queued) and refunds it.</summary>
        public void CancelAt(int index)
        {
            if (index <= 0)
            {
                CancelActive();
                return;
            }

            int queueIndex = index - 1;
            if (queueIndex < 0 || queueIndex >= _queue.Count) return;

            UnitDefinition[] arr = _queue.ToArray();
            _queue.Clear();
            UnitDefinition removed = arr[queueIndex];
            for (int i = 0; i < arr.Length; i++)
                if (i != queueIndex) _queue.Enqueue(arr[i]);

            Refund(removed);
        }

        public void CancelLast()
        {
            if (_queue.Count > 0) CancelAt(_queue.Count);
            else CancelActive();
        }

        private int PendingFood()
        {
            int sum = _active != null ? _active.foodCost : 0;
            foreach (UnitDefinition def in _queue)
                sum += def.foodCost;
            return sum;
        }

        private void Refund(UnitDefinition def)
            => _ledger.Refund(_building.OwnerId, new ResourceCost(def.goldCost, def.woodCost, 0));

        private void Update()
        {
            if (!_building.IsOperational) return;

            if (_active == null)
            {
                if (_queue.Count == 0) return;
                _active = _queue.Dequeue();
                _activeTotal = Mathf.Max(0.01f, _active.buildTime);
                _activeTimer = _activeTotal;
            }

            _activeTimer -= Time.deltaTime;
            if (_activeTimer <= 0f) CompleteActive();
        }

        private void CompleteActive()
        {
            Vector3 spawnPos = transform.position + transform.TransformVector(spawnOffset);
            Unit unit = _factory.Spawn(_active, _building.OwnerId, spawnPos, transform.rotation);
            if (unit != null)
            {
                Vector3 dest = _hasRally ? _rally
                    : (defaultRallyPoint != null ? defaultRallyPoint.position : spawnPos);
                unit.Movement?.MoveTo(dest);
            }
            _active = null;
        }
    }
}
