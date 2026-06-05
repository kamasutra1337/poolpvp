using Riftborne.Gameplay.Buildings;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.AI.Data
{
    /// <summary>
    /// A complete skirmish-opponent configuration: difficulty, posture, the faction loadout the
    /// brain trains/builds, and economy/military thresholds. Create via
    /// Assets &gt; Create &gt; Riftborne/AI &gt; AI Profile.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/AI/AI Profile", fileName = "AiProfile")]
    public sealed class AiProfile : ScriptableObject
    {
        public DifficultySettings difficulty;
        public AiPosture posture = AiPosture.Balanced;

        [Header("Starting economy")]
        public int startingGold = 500;
        public int startingWood = 200;
        public int startingFoodCap = 10;

        [Header("Loadout")]
        [Tooltip("Trained at the town hall; must carry a Harvester component.")]
        public UnitDefinition workerUnit;
        [Tooltip("Trained at the production building.")]
        public UnitDefinition[] armyUnits;
        [Tooltip("Drop-off + worker production. Place at the AI base on setup.")]
        public BuildingDefinition townHall;
        [Tooltip("Trains army units (e.g. Barracks).")]
        public BuildingDefinition productionBuilding;
        [Tooltip("Adds population/Food cap (e.g. Farm).")]
        public BuildingDefinition supplyBuilding;

        [Header("Economy")]
        [Tooltip("Worker count the brain aims for before going army-heavy.")]
        public int workerTarget = 8;
        [Tooltip("Build supply when free Food drops to/below this.")]
        public int supplyBufferFood = 2;

        [Header("Military")]
        [Tooltip("Army size that triggers an attack wave.")]
        public int armyAttackThreshold = 6;
        [Tooltip("Fall back when the engaged army shrinks to/below this.")]
        public int armyRetreatThreshold = 2;

        [Header("Build placement")]
        [Tooltip("Distance from the town hall where new buildings are placed.")]
        public float buildSpacing = 6f;
    }
}
