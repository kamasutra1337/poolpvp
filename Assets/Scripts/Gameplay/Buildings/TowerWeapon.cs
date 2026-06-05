using Riftborne.Core.Combat;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Gameplay.Buildings
{
    /// <summary>
    /// Static defensive weapon for towers (closes Phase 2's deferred tower attack). Auto-fires
    /// at the nearest enemy in range using the building definition's attack stats. Add to a
    /// building whose definition has attackDamage &gt; 0.
    /// </summary>
    [RequireComponent(typeof(Building))]
    [DisallowMultipleComponent]
    public sealed class TowerWeapon : MonoBehaviour, IInjectable
    {
        private Building _building;
        private UnitRegistry _registry;
        private readonly CooldownTimer _timer = new();

        private void Awake() => _building = GetComponent<Building>();

        public void Inject(IServiceContainer container) => _registry = container.Resolve<UnitRegistry>();

        private void Update()
        {
            if (_registry == null || !_building.IsOperational) return;

            BuildingDefinition def = _building.Definition;
            if (def == null || def.attackDamage <= 0f) return;

            _timer.Tick(Time.deltaTime);

            IDamageable target = TargetAcquisition.FindNearestEnemy(
                _registry, _building.OwnerId, transform.position, def.attackRange);
            if (target == null) return;

            if (_timer.IsReady)
            {
                target.TakeDamage(new DamageInfo(def.attackDamage, def.attackDamageType, _building.Id, _building.OwnerId));
                _timer.Start(1f / Mathf.Max(0.01f, def.attackSpeed));
            }
        }
    }
}
