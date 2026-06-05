using System.Collections.Generic;
using Riftborne.Core.Combat;
using Riftborne.Core.Events;
using Riftborne.Core.Heroes;
using Riftborne.Core.Lifecycle;
using Riftborne.Core.Units;
using UnityEngine;

namespace Riftborne.Units.Heroes
{
    /// <summary>
    /// Grants kill XP to the killer's nearby heroes (split share), applies the level curve,
    /// and raises XP/level events. Subscribes to <see cref="UnitDiedEvent"/> on Initialize.
    /// </summary>
    public sealed class ExperienceSystem : IInitializable
    {
        private static readonly int[] DefaultReqs = { 200, 320, 470, 650, 880, 1160, 1500, 1920, 2450 };
        private const int MaxLevel = 10;
        private const float ShareRadius = 12f;

        private readonly IEventBus _eventBus;
        private readonly UnitRegistry _registry;
        private readonly List<Hero> _buffer = new();
        private int[] _cumulative;

        public ExperienceSystem(IEventBus eventBus, UnitRegistry registry)
        {
            _eventBus = eventBus;
            _registry = registry;
            SetCurve(DefaultReqs);
        }

        /// <summary>Override the XP curve (per-level requirements: index 0 = 1→2, …).</summary>
        public void SetCurve(int[] perLevelRequirements)
        {
            int n = perLevelRequirements?.Length ?? 0;
            _cumulative = new int[n + 1];
            for (int i = 0; i < n; i++)
                _cumulative[i + 1] = _cumulative[i] + perLevelRequirements[i];
        }

        public void Initialize() => _eventBus.Subscribe<UnitDiedEvent>(OnUnitDied);

        private void OnUnitDied(UnitDiedEvent e)
        {
            if (e.Bounty <= 0 || e.KillerOwnerId == e.OwnerId) return;

            _buffer.Clear();
            var all = _registry.All;
            float sqrRadius = ShareRadius * ShareRadius;
            for (int i = 0; i < all.Count; i++)
            {
                if (all[i].OwnerId != e.KillerOwnerId) continue;
                if (!all[i].Transform.TryGetComponent(out Hero hero) || !hero.IsValid || !hero.Unit.IsAlive)
                    continue;
                if ((hero.transform.position - e.Position).sqrMagnitude <= sqrRadius)
                    _buffer.Add(hero);
            }

            if (_buffer.Count == 0) return;
            int share = Mathf.Max(1, e.Bounty / _buffer.Count);
            for (int i = 0; i < _buffer.Count; i++)
                Grant(_buffer[i], share);
        }

        private void Grant(Hero hero, int amount)
        {
            int cap = _cumulative[_cumulative.Length - 1];
            int newTotal = Mathf.Min(hero.CurrentXp + amount, cap);
            int newLevel = LevelForXp(newTotal);

            hero.ApplyExperience(newTotal, newLevel);
            _eventBus.Publish(new ExperienceGainedEvent(hero.Unit.Id, amount, newTotal, newLevel));
        }

        private int LevelForXp(int totalXp)
        {
            int level = 1;
            for (int i = 1; i < _cumulative.Length; i++)
            {
                if (totalXp >= _cumulative[i]) level = i + 1;
                else break;
            }
            return Mathf.Min(level, MaxLevel);
        }
    }
}
