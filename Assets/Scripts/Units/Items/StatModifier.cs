using System;

namespace Riftborne.Units.Items
{
    /// <summary>A single additive+multiplicative stat tweak from an item or passive.</summary>
    [Serializable]
    public struct StatModifier
    {
        public StatType stat;
        public float flat;
        [UnityEngine.Tooltip("Fractional bonus, e.g. 0.25 = +25%.")]
        public float percent;

        public StatModifier(StatType stat, float flat, float percent = 0f)
        {
            this.stat = stat;
            this.flat = flat;
            this.percent = percent;
        }
    }
}
