using Riftborne.Core.Combat;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Core.Events;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Gameplay.Buildings
{
    public enum BuildingState { UnderConstruction, Operational, Destroyed }

    /// <summary>
    /// A constructible, selectable, destructible building. Tap-selectable (ISelectable)
    /// but intentionally not box-selectable. Implements <see cref="IResourceDropOff"/> so
    /// drop-off buildings can receive worker deliveries once operational.
    ///
    /// Two entry paths:
    ///   - factory-spawned: <see cref="BeginConstruction"/> (builds over time);
    ///   - scene-placed: <see cref="Inject"/> initialises it as already operational.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class Building : MonoBehaviour, ISelectable, IResourceDropOff, IDamageable, IInjectable
    {
        [SerializeField] private BuildingDefinition definition;
        [SerializeField] private int ownerId;
        [SerializeField] private GameObject selectionIndicator;
        [Tooltip("Optional visual root scaled up as construction progresses.")]
        [SerializeField] private Transform modelRoot;

        private static int _nextId = 1;

        private IResourceLedger _ledger;
        private DropOffRegistry _dropOffs;
        private UnitRegistry _units;
        private IEventBus _eventBus;

        private BuildingState _state = BuildingState.UnderConstruction;
        private float _buildProgress;
        private float _health;
        private bool _configured;
        private bool _registered;
        private bool _registeredDropOff;
        private bool _foodApplied;
        private bool _economyReversed;

        public int Id { get; private set; }
        public int OwnerId => ownerId;
        public Transform Transform => transform;
        public bool IsSelected { get; private set; }
        public Vector3 Position => transform.position;
        public BuildingState State => _state;
        public BuildingDefinition Definition => definition;
        public float BuildProgress01 => _buildProgress;
        public float HealthNormalized =>
            definition != null && definition.maxHealth > 0f ? _health / definition.maxHealth : 0f;

        public bool IsOperational => _state == BuildingState.Operational;
        public bool Accepts(ResourceType type) => definition != null && definition.isResourceDropOff;

        private void Awake()
        {
            Id = _nextId++;
            ShowIndicator(false);
        }

        public void Inject(IServiceContainer container)
        {
            _ledger = container.Resolve<IResourceLedger>();
            _dropOffs = container.Resolve<DropOffRegistry>();
            _units = container.Resolve<UnitRegistry>();
            _eventBus = container.Resolve<IEventBus>();

            if (!_configured && definition != null)
            {
                // Scene-placed building: never touched by the factory — bring it up built.
                BeginConstruction(definition, ownerId, _ledger, _dropOffs, _units, _eventBus, instant: true);
            }
            else
            {
                // Factory-spawned: already configured by BeginConstruction; just ensure registration.
                RegisterOnce();
            }
        }

        /// <summary>Called by <see cref="BuildingFactory"/> immediately after spawn.</summary>
        public void BeginConstruction(
            BuildingDefinition def, int owner,
            IResourceLedger ledger, DropOffRegistry dropOffs, UnitRegistry units, IEventBus eventBus,
            bool instant = false)
        {
            definition = def;
            ownerId = owner;
            _ledger = ledger;
            _dropOffs = dropOffs;
            _units = units;
            _eventBus = eventBus;
            _configured = true;

            // Reset per-life state so a pooled/reused instance starts clean.
            _registeredDropOff = false;
            _foodApplied = false;
            _economyReversed = false;
            _buildProgress = instant ? 1f : 0f;
            _health = Mathf.Max(1f, def.maxHealth * 0.1f);
            _state = BuildingState.UnderConstruction;

            RegisterOnce();
            ApplyConstructionVisual();

            if (instant) Complete();
        }

        private void Update()
        {
            if (_state != BuildingState.UnderConstruction || definition == null) return;

            _buildProgress += Time.deltaTime / Mathf.Max(0.01f, definition.buildTimeSeconds);
            _health = Mathf.Lerp(definition.maxHealth * 0.1f, definition.maxHealth, _buildProgress);
            ApplyConstructionVisual();

            if (_buildProgress >= 1f) Complete();
        }

        private void Complete()
        {
            _buildProgress = 1f;
            _health = definition.maxHealth;
            _state = BuildingState.Operational;
            ApplyConstructionVisual();

            if (definition.foodProvided > 0)
            {
                _ledger.AddFoodCap(ownerId, definition.foodProvided);
                _foodApplied = true;
            }

            if (definition.isResourceDropOff && !_registeredDropOff)
            {
                _dropOffs.Register(this);
                _registeredDropOff = true;
            }
        }

        public bool IsAlive => _state != BuildingState.Destroyed && _health > 0f;

        public void TakeDamage(in DamageInfo info)
        {
            if (_state == BuildingState.Destroyed) return;

            float effective = info.Type == DamageType.Physical
                ? info.Amount * (1f - ArmorReduction(definition != null ? definition.armor : 0f))
                : info.Amount;

            _health = Mathf.Max(0f, _health - Mathf.Max(0f, effective));
            if (_health <= 0f) Demolish();
        }

        private static float ArmorReduction(float armor)
        {
            if (armor <= 0f) return 0f;
            float a = 0.06f * armor;
            return a / (1f + a);
        }

        public void Demolish()
        {
            if (_state == BuildingState.Destroyed) return;
            _state = BuildingState.Destroyed;

            ReverseEconomy();
            _units?.Unregister(this);
            _registered = false;
            Object.Destroy(gameObject);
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
            if (_registered || _units == null) return;
            _units.Register(this);
            _registered = true;
        }

        /// <summary>Undoes operational economy effects (food cap, drop-off) exactly once.</summary>
        private void ReverseEconomy()
        {
            if (_economyReversed) return;
            _economyReversed = true;

            if (_registeredDropOff && _dropOffs != null)
            {
                _dropOffs.Unregister(this);
                _registeredDropOff = false;
            }
            if (_foodApplied && _ledger != null && definition != null)
            {
                _ledger.AddFoodCap(ownerId, -definition.foodProvided);
                _foodApplied = false;
            }
        }

        private void ApplyConstructionVisual()
        {
            if (modelRoot == null) return;
            float s = Mathf.Lerp(0.4f, 1f, _buildProgress);
            modelRoot.localScale = new Vector3(1f, s, 1f);
        }

        private void ShowIndicator(bool on)
        {
            if (selectionIndicator != null)
                selectionIndicator.SetActive(on);
        }

        private void OnDestroy()
        {
            // Destroyed outside Demolish() (scene unload, direct Destroy): still undo economy.
            if (_state != BuildingState.Destroyed)
            {
                ReverseEconomy();
                _units?.Unregister(this);
                _registered = false;
            }
        }
    }
}
