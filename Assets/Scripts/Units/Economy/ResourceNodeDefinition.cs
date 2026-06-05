using Riftborne.Core.Economy;
using UnityEngine;

namespace Riftborne.Units.Economy
{
    /// <summary>
    /// Data for a gold mine or wood grove. Designers create assets via
    /// Assets &gt; Create &gt; Riftborne &gt; Resource Node.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Resource Node", fileName = "ResourceNodeDefinition")]
    public sealed class ResourceNodeDefinition : ScriptableObject
    {
        public ResourceType resourceType = ResourceType.Gold;

        [Tooltip("Total extractable amount before depletion (ignored if Unlimited).")]
        public int totalAmount = 12000;

        [Tooltip("Amount carried back per trip.")]
        public int gatherRatePerTrip = 10;

        [Tooltip("Seconds the worker spends gathering one load at the node.")]
        public float tripGatherSeconds = 1.4f;

        [Tooltip("Soft cap on simultaneous gatherers (gold mines); large/ignored for forests.")]
        public int maxGatherers = 5;

        [Tooltip("Never depletes (typical for forests).")]
        public bool unlimited = false;
    }
}
