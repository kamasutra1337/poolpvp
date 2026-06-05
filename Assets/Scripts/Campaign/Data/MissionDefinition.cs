using UnityEngine;

namespace Riftborne.Campaign.Data
{
    /// <summary>
    /// A data-driven mission: start state, objectives, lose conditions, and the trigger graph.
    /// Win = all non-optional objectives complete; lose = any lose condition met. Create via
    /// Assets &gt; Create &gt; Riftborne/Campaign &gt; Mission.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Campaign/Mission", fileName = "MissionDefinition")]
    public sealed class MissionDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string missionId = "VB_M01";
        public string title = "Mission";
        [TextArea] public string briefing;
        public MissionType missionType = MissionType.DestroyEnemy;

        [Header("Start state (applied to the local player)")]
        public int startGold = 400;
        public int startWood = 150;
        public int startFoodCap = 10;

        [Header("Objectives (optional = bonus)")]
        public ObjectiveDefinition[] objectives;

        [Header("Lose conditions")]
        public LoseCondition[] loseConditions;

        [Header("Scripting")]
        public TriggerDefinition[] triggers;

        [Header("Scoring / reward")]
        public int parTimeSeconds = 600;
        [Tooltip("Identifier granted on victory (next mission / unlock).")]
        public string rewardUnlock;
    }
}
