using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Core.Events;
using Riftborne.Core.Pooling;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Gameplay.Buildings
{
    /// <summary>
    /// Spawns buildings from definitions through the object pool and kicks off
    /// construction. The single creation path for buildings. Injects services into the
    /// building's other <see cref="IInjectable"/> components (e.g. ProductionComponent)
    /// after construction is configured.
    /// </summary>
    public sealed class BuildingFactory
    {
        private readonly IObjectPool _pool;
        private readonly IResourceLedger _ledger;
        private readonly DropOffRegistry _dropOffs;
        private readonly UnitRegistry _units;
        private readonly IEventBus _eventBus;
        private readonly IServiceContainer _container;

        public BuildingFactory(IObjectPool pool, IResourceLedger ledger,
            DropOffRegistry dropOffs, UnitRegistry units, IEventBus eventBus, IServiceContainer container)
        {
            _pool = pool;
            _ledger = ledger;
            _dropOffs = dropOffs;
            _units = units;
            _eventBus = eventBus;
            _container = container;
        }

        public Building Place(BuildingDefinition def, int ownerId, Vector3 position, Quaternion rotation, bool instant = false)
        {
            if (def == null || def.prefab == null)
            {
                Debug.LogError("[BuildingFactory] Cannot place: definition or prefab is null.");
                return null;
            }

            GameObject go = _pool.Get(def.prefab, position, rotation);
            if (!go.TryGetComponent(out Building building))
                building = go.AddComponent<Building>();

            // Configure the building FIRST (marks it as configured) so the subsequent
            // Building.Inject takes the "already built" path instead of re-initialising.
            building.BeginConstruction(def, ownerId, _ledger, _dropOffs, _units, _eventBus, instant);

            var injectables = go.GetComponentsInChildren<IInjectable>(true);
            for (int i = 0; i < injectables.Length; i++)
                injectables[i].Inject(_container);

            return building;
        }
    }
}
