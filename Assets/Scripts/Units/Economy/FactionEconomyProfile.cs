using UnityEngine;

namespace Riftborne.Units.Economy
{
    /// <summary>
    /// Per-faction economy starting conditions and gather modifiers. Drives the
    /// initial <see cref="Riftborne.Core.Economy.IResourceLedger.RegisterPlayer"/> call.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Faction Economy Profile", fileName = "FactionEconomyProfile")]
    public sealed class FactionEconomyProfile : ScriptableObject
    {
        [Header("Starting resources")]
        public int startingGold = 500;
        public int startingWood = 200;
        public int startingFoodCap = 10;

        [Header("Gather modifiers (1 = baseline)")]
        public float goldGatherModifier = 1f;
        public float woodGatherModifier = 1f;
    }
}
