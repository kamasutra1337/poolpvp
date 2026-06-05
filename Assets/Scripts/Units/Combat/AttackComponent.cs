using Riftborne.Core.Combat;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Units.Combat
{
    /// <summary>
    /// Auto-attack for combat units. Pursues an ordered target, or — when idle — acquires the
    /// nearest enemy within <see cref="acquisitionRange"/>. Deals damage through the unit's
    /// runtime stats at its attack speed. Add only to units that should fight.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AttackComponent : MonoBehaviour, IInjectable
    {
        [SerializeField] private float acquisitionRange = 8f;
        [SerializeField] private float leashMultiplier = 1.5f;
        [SerializeField] private bool autoAcquire = true;
        [SerializeField] private float turnSpeed = 14f;

        private Unit _unit;
        private IUnitMovement _movement;
        private UnitRegistry _registry;
        private readonly CooldownTimer _attackTimer = new();

        private IDamageable _orderedTarget;
        private IDamageable _currentTarget;

        private void Awake()
        {
            _unit = GetComponent<Unit>();
            _movement = GetComponent<IUnitMovement>();
        }

        public void Inject(IServiceContainer container) => _registry = container.Resolve<UnitRegistry>();

        /// <summary>Issues an explicit attack order (overrides auto-acquire until the target dies).</summary>
        public void SetTarget(IDamageable target) => _orderedTarget = target;

        public void StopAttacking()
        {
            _orderedTarget = null;
            _currentTarget = null;
        }

        private void Update()
        {
            if (_unit == null || _unit.Stats == null || !_unit.IsAlive) return;
            _attackTimer.Tick(Time.deltaTime);

            IDamageable target = ResolveTarget();
            if (target == null)
            {
                _currentTarget = null;
                return;
            }

            _currentTarget = target;
            Engage(target);
        }

        private IDamageable ResolveTarget()
        {
            if (_orderedTarget != null && _orderedTarget.IsAlive) return _orderedTarget;
            _orderedTarget = null;

            float leash = acquisitionRange * leashMultiplier;
            if (_currentTarget != null && _currentTarget.IsAlive && WithinRange(_currentTarget, leash))
                return _currentTarget;

            if (autoAcquire && (_movement == null || _movement.HasReachedDestination))
                return TargetAcquisition.FindNearestEnemy(_registry, _unit.OwnerId, transform.position, acquisitionRange);

            return null;
        }

        private void Engage(IDamageable target)
        {
            Vector3 tp = target.Transform.position;
            float attackRange = _unit.Stats.AttackRange;

            if ((tp - transform.position).sqrMagnitude > attackRange * attackRange)
            {
                _movement?.MoveTo(tp);
                return;
            }

            _movement?.Stop();
            Face(tp);

            if (_attackTimer.IsReady)
            {
                target.TakeDamage(new DamageInfo(
                    _unit.Stats.Damage, _unit.Definition.attackDamageType, _unit.Id, _unit.OwnerId));
                _attackTimer.Start(1f / Mathf.Max(0.01f, _unit.Stats.AttackSpeed));
            }
        }

        private void Face(Vector3 worldPoint)
        {
            Vector3 dir = worldPoint - transform.position;
            dir.y = 0f;
            if (dir.sqrMagnitude < 0.0001f) return;
            transform.rotation = Quaternion.Slerp(
                transform.rotation, Quaternion.LookRotation(dir), turnSpeed * Time.deltaTime);
        }

        private bool WithinRange(IDamageable target, float range)
            => (target.Transform.position - transform.position).sqrMagnitude <= range * range;
    }
}
