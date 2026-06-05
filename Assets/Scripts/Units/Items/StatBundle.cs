using System.Collections.Generic;

namespace Riftborne.Units.Items
{
    /// <summary>
    /// Accumulates <see cref="StatModifier"/>s from all sources (items, learned passives)
    /// so derived-stat math applies flat then percent per <see cref="StatType"/>.
    /// </summary>
    public sealed class StatBundle
    {
        private readonly Dictionary<StatType, float> _flat = new();
        private readonly Dictionary<StatType, float> _percent = new();

        public void Clear()
        {
            _flat.Clear();
            _percent.Clear();
        }

        public void Add(in StatModifier modifier)
        {
            _flat.TryGetValue(modifier.stat, out float f);
            _flat[modifier.stat] = f + modifier.flat;
            _percent.TryGetValue(modifier.stat, out float p);
            _percent[modifier.stat] = p + modifier.percent;
        }

        public float Flat(StatType stat) => _flat.TryGetValue(stat, out float f) ? f : 0f;
        public float Percent(StatType stat) => _percent.TryGetValue(stat, out float p) ? p : 0f;

        /// <summary>Applies this bundle's flat then percent contribution to a base value.</summary>
        public float Apply(StatType stat, float baseValue) => (baseValue + Flat(stat)) * (1f + Percent(stat));
    }
}
