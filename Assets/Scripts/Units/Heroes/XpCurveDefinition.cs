using UnityEngine;

namespace Riftborne.Units.Heroes
{
    /// <summary>
    /// XP required to advance each hero level. Index 0 = 1→2 … index 8 = 9→10.
    /// Defaults to the canon curve; override per game mode.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/XP Curve", fileName = "XpCurveDefinition")]
    public sealed class XpCurveDefinition : ScriptableObject
    {
        public int[] xpToNextLevel = { 200, 320, 470, 650, 880, 1160, 1500, 1920, 2450 };
    }
}
