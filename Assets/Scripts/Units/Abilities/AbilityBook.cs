using System.Collections.Generic;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Events;
using Riftborne.Core.Heroes;
using Riftborne.Core.Pooling;
using Riftborne.Core.Units;
using Riftborne.Units.Heroes;
using Riftborne.Units.Items;
using UnityEngine;

namespace Riftborne.Units.Abilities
{
    /// <summary>
    /// A hero's learned abilities: ranks, cooldowns, casting, and passive aggregation.
    /// Built from the <see cref="HeroDefinition.abilities"/> list. Add alongside Hero + Unit.
    /// </summary>
    [RequireComponent(typeof(Hero))]
    [DisallowMultipleComponent]
    public sealed class AbilityBook : MonoBehaviour, IInjectable
    {
        private readonly List<AbilityInstance> _instances = new();

        private Hero _hero;
        private Unit _unit;
        private UnitRegistry _registry;
        private IObjectPool _pool;
        private IEventBus _eventBus;

        public IReadOnlyList<AbilityInstance> Abilities => _instances;

        public void Inject(IServiceContainer container)
        {
            _hero = GetComponent<Hero>();
            _unit = GetComponent<Unit>();
            _registry = container.Resolve<UnitRegistry>();
            _pool = container.Resolve<IObjectPool>();
            _eventBus = container.Resolve<IEventBus>();

            BuildInstances();
            // Refresh derived stats now that passives exist, regardless of inject order
            // (no-op if the hero hasn't injected yet; the hero recomputes after this anyway).
            _hero?.Recalculate();
        }

        private void BuildInstances()
        {
            _instances.Clear();
            if (_unit.Definition is not HeroDefinition heroDef || heroDef.abilities == null) return;

            for (int i = 0; i < heroDef.abilities.Length; i++)
                if (heroDef.abilities[i] != null)
                    _instances.Add(new AbilityInstance(heroDef.abilities[i]));
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            for (int i = 0; i < _instances.Count; i++)
                _instances[i].Tick(dt);
        }

        public bool TryLearn(int index)
        {
            if (index < 0 || index >= _instances.Count) return false;
            AbilityInstance inst = _instances[index];
            if (_hero.AbilityPoints <= 0 || !inst.CanRankUp(_hero.Level)) return false;

            inst.RankUp();
            _hero.SpendAbilityPoint();
            _hero.Recalculate(); // passives may have changed
            return true;
        }

        public bool TryCast(int index, IDamageable target, Vector3 point)
        {
            if (index < 0 || index >= _instances.Count) return false;

            AbilityInstance inst = _instances[index];
            AbilityDefinition def = inst.Definition;
            if (!inst.IsLearned || def.IsPassive || !inst.IsReady) return false;

            int manaCost = def.ManaCost(inst.Rank);
            if (_hero.CurrentMana < manaCost) return false;

            if (!IsInRange(def, target, point)) return false;

            _hero.SpendMana(manaCost);
            inst.Cooldown.Start(def.Cooldown(inst.Rank));
            AbilityResolver.Execute(def, inst.Rank, _hero, target, point, _registry, _pool);
            _eventBus.Publish(new AbilityCastEvent(_unit.Id, def.abilityId, inst.Rank));
            return true;
        }

        private bool IsInRange(AbilityDefinition def, IDamageable target, Vector3 point)
        {
            if (def.range <= 0f || def.targeting == TargetingMode.Self || def.targeting == TargetingMode.None)
                return true;

            Vector3 tp = def.targeting == TargetingMode.Point
                ? point
                : (target != null ? target.Transform.position : transform.position);
            return (tp - transform.position).sqrMagnitude <= def.range * def.range;
        }

        /// <summary>Adds learned passives' stat contributions into the hero's stat bundle.</summary>
        public void AggregatePassives(StatBundle bundle)
        {
            for (int i = 0; i < _instances.Count; i++)
            {
                AbilityInstance inst = _instances[i];
                if (!inst.IsLearned || !inst.Definition.IsPassive) continue;

                float value = inst.Definition.PassiveValue(inst.Rank);
                bundle.Add(inst.Definition.passiveIsPercent
                    ? new StatModifier(inst.Definition.passiveStat, 0f, value)
                    : new StatModifier(inst.Definition.passiveStat, value, 0f));
            }
        }
    }
}
