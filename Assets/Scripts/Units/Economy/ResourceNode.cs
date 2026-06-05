using Riftborne.Core.Economy;
using UnityEngine;

namespace Riftborne.Units.Economy
{
    /// <summary>
    /// A harvestable node in the world. Put its collider on the "Selectable" layer so
    /// tapping it (with workers selected) issues a harvest order.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class ResourceNode : MonoBehaviour
    {
        [SerializeField] private ResourceNodeDefinition definition;

        private int _remaining;

        public ResourceNodeDefinition Definition => definition;
        public ResourceType ResourceType => definition.resourceType;
        public Vector3 Position => transform.position;
        public float TripGatherSeconds => definition.tripGatherSeconds;
        public int RemainingAmount => _remaining;
        public bool IsDepleted => !definition.unlimited && _remaining <= 0;

        private void Awake() => _remaining = definition != null ? definition.totalAmount : 0;

        /// <summary>Extracts up to one trip's worth; returns the amount actually granted.</summary>
        public int Extract()
        {
            if (definition == null) return 0;
            if (definition.unlimited) return definition.gatherRatePerTrip;

            int granted = Mathf.Min(definition.gatherRatePerTrip, _remaining);
            _remaining -= granted;
            return granted;
        }
    }
}
