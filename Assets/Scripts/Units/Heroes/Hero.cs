using Riftborne.Core.DI;
using Riftborne.Core.Events;
using Riftborne.Core.Heroes;
using Riftborne.Units.Abilities;
using Riftborne.Units.Items;
using UnityEngine;

namespace Riftborne.Units.Heroes
{
    /// <summary>
    /// Hero runtime: attributes, level, XP, mana, and derived-stat recalculation.
    /// A composition partner of <see cref="Unit"/> (not a subclass) — add Hero + AbilityBook +
    /// Inventory components to a unit whose definition is a <see cref="HeroDefinition"/>.
    /// </summary>
    [RequireComponent(typeof(Unit))]
    [DisallowMultipleComponent]
    public sealed class Hero : MonoBehaviour, IInjectable
    {
        private readonly StatBundle _bundle = new();

        private Unit _unit;
        private HeroDefinition _heroDef;
        private AbilityBook _abilityBook;
        private Inventory _inventory;
        private IEventBus _eventBus;

        private HeroDerivedStats _derived;
        private float _currentMana;

        public int Level { get; private set; } = 1;
        public int CurrentXp { get; private set; }
        public int AbilityPoints { get; private set; } = 1;
        public float CurrentMana => _currentMana;
        public float MaxMana => _derived.MaxMana;
        public float SpellPower => _derived.SpellPower;
        public Unit Unit => _unit;
        public int OwnerId => _unit != null ? _unit.OwnerId : 0;
        public HeroDefinition Definition => _heroDef;
        public bool IsValid => _heroDef != null;

        private void Awake() => _unit = GetComponent<Unit>();

        public void Inject(IServiceContainer container)
        {
            _eventBus = container.Resolve<IEventBus>();
            _heroDef = _unit.Definition as HeroDefinition;
            if (_heroDef == null)
            {
                Debug.LogError($"[Hero] {name} has no HeroDefinition; disabling.");
                enabled = false;
                return;
            }

            // Reset per-instance progression so a pooled/reused hero starts fresh.
            Level = 1;
            CurrentXp = 0;
            AbilityPoints = 1;
            _currentMana = 0f;

            _abilityBook = GetComponent<AbilityBook>();
            _inventory = GetComponent<Inventory>();
            _unit.SetHero(true);

            Recalculate();
            _unit.Stats.Heal(_unit.Stats.MaxHealth); // spawn at full health
            _currentMana = _derived.MaxMana;         // start full mana
        }

        public float AttributeValue(HeroAttribute attribute) => attribute switch
        {
            HeroAttribute.Strength => _derived.Strength,
            HeroAttribute.Agility => _derived.Agility,
            _ => _derived.Intelligence
        };

        /// <summary>Recomputes derived stats from attributes + items + passives and pushes them to the unit.</summary>
        /// <param name="fromLevelUp">True only on level-up, so the gained MaxHealth heals the hero.</param>
        public void Recalculate(bool fromLevelUp = false)
        {
            if (_heroDef == null || _unit.Stats == null) return;

            _bundle.Clear();
            _inventory?.AggregateInto(_bundle);
            _abilityBook?.AggregatePassives(_bundle);

            _derived = HeroStats.Compute(_heroDef, Level, _bundle);
            _unit.Stats.SetCombatStats(_derived.MaxHealth, _derived.Damage, _derived.Armor,
                _derived.MagicResist, _derived.AttackSpeed, _derived.AttackRange, healOnIncrease: fromLevelUp);

            if (_currentMana > _derived.MaxMana) _currentMana = _derived.MaxMana;
        }

        private void Update()
        {
            if (_heroDef == null) return;
            float dt = Time.deltaTime;
            _currentMana = Mathf.Min(_derived.MaxMana, _currentMana + _derived.ManaRegen * dt);
            if (_unit.IsAlive) _unit.Stats.Heal(_derived.HpRegen * dt);
        }

        public bool SpendMana(float amount)
        {
            if (_currentMana < amount) return false;
            _currentMana -= amount;
            return true;
        }

        public void SpendAbilityPoint() => AbilityPoints = Mathf.Max(0, AbilityPoints - 1);

        /// <summary>Called by the ExperienceSystem after it computes the new total XP and level.</summary>
        public void ApplyExperience(int newTotalXp, int newLevel)
        {
            CurrentXp = newTotalXp;
            if (newLevel <= Level) return;

            int gained = newLevel - Level;
            Level = newLevel;
            AbilityPoints += gained;
            Recalculate(fromLevelUp: true);
            _eventBus?.Publish(new HeroLeveledEvent(_unit.Id, Level));
        }
    }
}
