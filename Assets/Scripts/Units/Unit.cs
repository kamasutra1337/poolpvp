using Riftborne.Core.Combat;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Events;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Units
{
    /// <summary>
    /// The runtime unit. Implements selection, movement, and damage contracts so the rest
    /// of the game interacts through Core interfaces only.
    /// Two entry paths:
    ///   - scene-placed units receive <see cref="Inject"/> from the bootstrap;
    ///   - factory-spawned units are configured via <see cref="Initialize"/>.
    /// Death publishes <see cref="UnitDiedEvent"/>; the despawn (pool + Food release) and XP
    /// grant are handled by subscribers (CombatDeathService, ExperienceSystem).
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class Unit : MonoBehaviour, IMovableSelectable, IBoxSelectable, IDamageable, IInjectable
    {
        [SerializeField] private UnitDefinition definition;
        [SerializeField] private int ownerId;
        [Tooltip("Optional child (decal/ring) toggled on selection.")]
        [SerializeField] private GameObject selectionIndicator;

        private static int _nextId = 1;

        private UnitRegistry _registry;
        private IEventBus _eventBus;
        private IUnitMovement _movement;
        private bool _registered;
        private bool _isDead;

        public int Id { get; private set; }
        public int OwnerId => ownerId;
        public Transform Transform => transform;
        public bool IsSelected { get; private set; }
        public bool IsHero { get; private set; }
        public IUnitMovement Movement => _movement;
        public UnitRuntimeStats Stats { get; private set; }
        public UnitDefinition Definition => definition;
        public bool IsAlive => !_isDead && Stats != null && Stats.IsAlive;

        private void Awake()
        {
            Id = _nextId++;
            _movement = GetComponent<IUnitMovement>();
            if (definition != null)
            {
                Stats = new UnitRuntimeStats(definition);
                _movement?.SetSpeed(definition.moveSpeed);
            }
            ShowIndicator(false);
        }

        /// <summary>Called by the bootstrap (scene units) and the factory (spawned units).</summary>
        public void Inject(IServiceContainer container)
        {
            _registry = container.Resolve<UnitRegistry>();
            _eventBus = container.Resolve<IEventBus>();
            RegisterOnce();
        }

        /// <summary>Called by <see cref="UnitFactory"/> for spawned units.</summary>
        public void Initialize(UnitDefinition def, int owner, UnitRegistry registry)
        {
            definition = def;
            ownerId = owner;
            Stats = new UnitRuntimeStats(def);
            _movement = GetComponent<IUnitMovement>();
            _movement?.SetSpeed(def.moveSpeed);
            _registry = registry;
            _registered = false; // a pooled/reused instance must re-register
            _isDead = false;
            RegisterOnce();
        }

        /// <summary>Flags this unit as a hero (set by the Hero component) for events/XP weighting.</summary>
        public void SetHero(bool isHero) => IsHero = isHero;

        public void TakeDamage(in DamageInfo info)
        {
            if (_isDead || Stats == null) return;

            float dealt = Stats.ApplyDamage(info);
            _eventBus?.Publish(new DamageDealtEvent(Id, info.AttackerOwnerId, dealt));

            if (!Stats.IsAlive) Die(info);
        }

        private void Die(in DamageInfo killingBlow)
        {
            if (_isDead) return;
            _isDead = true;

            int bounty = definition != null ? definition.xpBounty : 0;
            _eventBus?.Publish(new UnitDiedEvent(
                Id, ownerId, killingBlow.AttackerId, killingBlow.AttackerOwnerId,
                bounty, IsHero, transform.position));
        }

        public void OnSelected()
        {
            IsSelected = true;
            ShowIndicator(true);
        }

        public void OnDeselected()
        {
            IsSelected = false;
            ShowIndicator(false);
        }

        private void RegisterOnce()
        {
            if (_registered || _registry == null) return;
            _registry.Register(this);
            _registered = true;
        }

        private void ShowIndicator(bool on)
        {
            if (selectionIndicator != null)
                selectionIndicator.SetActive(on);
        }

        private void OnDestroy()
        {
            _registry?.Unregister(this);
            _registered = false;
        }
    }
}
