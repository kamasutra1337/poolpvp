using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Core.Pooling;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Units
{
    /// <summary>
    /// Spawns units from <see cref="UnitDefinition"/> assets through the object pool.
    /// The single creation path — production code never calls Object.Instantiate on units.
    /// Owns Food accounting: a unit consumes its Food on spawn and releases it on despawn,
    /// so FoodUsed always tracks the living population. Also injects services into the
    /// spawned object's <see cref="IInjectable"/> components (e.g. Harvester), since the
    /// bootstrap only auto-injects scene objects at startup.
    /// </summary>
    public sealed class UnitFactory
    {
        private readonly IObjectPool _pool;
        private readonly UnitRegistry _registry;
        private readonly IServiceContainer _container;
        private readonly IResourceLedger _ledger;

        public UnitFactory(IObjectPool pool, UnitRegistry registry, IServiceContainer container, IResourceLedger ledger)
        {
            _pool = pool;
            _registry = registry;
            _container = container;
            _ledger = ledger;
        }

        public Unit Spawn(UnitDefinition definition, int ownerId, Vector3 position, Quaternion rotation)
        {
            if (definition == null || definition.prefab == null)
            {
                Debug.LogError("[UnitFactory] Cannot spawn: definition or prefab is null.");
                return null;
            }

            GameObject go = _pool.Get(definition.prefab, position, rotation);
            if (!go.TryGetComponent(out Unit unit))
                unit = go.AddComponent<Unit>();

            unit.Initialize(definition, ownerId, _registry);
            unit.Movement?.Warp(position);
            _ledger.ConsumeFood(ownerId, definition.foodCost);

            InjectComponents(go);
            return unit;
        }

        public void Despawn(Unit unit)
        {
            if (unit == null) return;
            if (unit.Definition != null)
                _ledger.ReleaseFood(unit.OwnerId, unit.Definition.foodCost);
            _registry.Unregister(unit);
            _pool.Release(unit.gameObject);
        }

        private void InjectComponents(GameObject go)
        {
            var injectables = go.GetComponentsInChildren<IInjectable>(true);
            for (int i = 0; i < injectables.Length; i++)
                injectables[i].Inject(_container);
        }
    }
}
