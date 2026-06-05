using System;
using UnityEngine;

namespace Riftborne.Campaign.Data
{
    /// <summary>A condition that, when met, ends the mission in defeat.</summary>
    [Serializable]
    public struct LoseCondition
    {
        public LoseConditionKind kind;
        [Tooltip("Seconds before defeat (TimeLimit only).")]
        public float timeLimitSeconds;
    }
}
