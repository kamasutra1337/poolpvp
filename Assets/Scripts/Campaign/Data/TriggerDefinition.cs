using System;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.Campaign.Data
{
    /// <summary>
    /// An event → action scripting rule, authored inline on a mission. Fires once
    /// (one-shot) when its condition is met.
    /// </summary>
    [Serializable]
    public struct TriggerDefinition
    {
        public string triggerId;

        [Header("Condition")]
        public TriggerCondition condition;
        [Tooltip("Seconds (OnTimer).")]
        public float timeSeconds;
        [Tooltip("Objective index (OnObjectiveComplete).")]
        public int objectiveIndex;

        [Header("Action")]
        public TriggerActionKind action;

        [Header("Spawn Wave")]
        public UnitDefinition spawnUnit;
        public int spawnCount;
        public Vector3 spawnPosition;
        [Tooltip("Owner of the spawned units (1 = enemy AI/raiders, 0 = player reinforcements).")]
        public int spawnOwnerId;

        [Header("Dialogue")]
        public DialogueDefinition dialogue;

        [Header("Grant Resources")]
        public int grantGold;
        public int grantWood;
    }
}
