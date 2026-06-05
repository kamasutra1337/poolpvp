using System;
using UnityEngine;

namespace Riftborne.Campaign.Data
{
    /// <summary>
    /// A single objective, authored inline on a mission. Kept serializable (not a separate SO)
    /// for slice simplicity; the unused fields per kind are simply ignored.
    /// </summary>
    [Serializable]
    public struct ObjectiveDefinition
    {
        public string objectiveId;
        [Tooltip("HUD tracker text.")]
        public string label;
        public ObjectiveKind kind;
        [Tooltip("Bonus objectives don't gate victory.")]
        public bool optional;

        [Header("Survive")]
        public float durationSeconds;

        [Header("Reach Location")]
        public Vector3 location;
        public float radius;
        [Tooltip("Only the hero entering the area counts (escort).")]
        public bool heroOnly;

        [Header("Collect Gold")]
        public int goldAmount;

        [Header("Destroy")]
        [Tooltip("Owner id whose units/buildings must all be destroyed (1 = enemy).")]
        public int targetOwnerId;
    }
}
