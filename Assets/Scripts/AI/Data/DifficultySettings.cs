using UnityEngine;

namespace Riftborne.AI.Data
{
    /// <summary>
    /// Difficulty as data, not branched code (design §5). Identical brain logic runs at every
    /// tier; only these named, non-cheating knobs change. Create via
    /// Assets &gt; Create &gt; Riftborne/AI &gt; Difficulty Settings.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/AI/Difficulty Settings", fileName = "DifficultySettings")]
    public sealed class DifficultySettings : ScriptableObject
    {
        public string displayName = "Medium";

        [Header("Handicaps (named, legitimate)")]
        [Tooltip("Multiplier on GATHERED income (applied at credit time, never free-minted). Easy 0.9, Hard 1.15.")]
        public float resourceMultiplier = 1f;
        [Tooltip("Actions/minute cap (token bucket). Easy 40, Medium 90, Hard 180.")]
        public int apmCap = 90;

        [Header("Behaviour")]
        [Tooltip("Seconds between brain ticks of the heavy layers (4 Hz = 0.25).")]
        public float reactionDelay = 0.25f;
        [Tooltip("Keep the population cap ahead of demand proactively (Medium+).")]
        public bool proactiveSupply = true;
        [Tooltip("Heroes cast abilities (Medium+).")]
        public bool useAbilities = true;
        [Range(0f, 1f)]
        [Tooltip("Chance to drop a non-critical action (Easy 0.25, Hard 0).")]
        public float mistakeRate = 0.08f;
    }
}
