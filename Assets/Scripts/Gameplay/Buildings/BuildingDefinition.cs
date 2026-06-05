using System.Collections.Generic;
using Riftborne.Core.Economy;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.Gameplay.Buildings
{
    /// <summary>
    /// Data-driven building blueprint. Designers create assets via
    /// Assets &gt; Create &gt; Riftborne &gt; Building Definition. Zero hardcoded numbers.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Building Definition", fileName = "BuildingDefinition")]
    public sealed class BuildingDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string id = "building_id";
        public string displayName = "Building";
        public BuildingType buildingType = BuildingType.Barracks;
        [Tooltip("Visual prefab. Needs a Collider on the 'Selectable' layer.")]
        public GameObject prefab;

        [Header("Cost & Construction")]
        public int goldCost = 160;
        public int woodCost = 40;
        public float buildTimeSeconds = 30f;

        [Header("Durability")]
        public float maxHealth = 800f;
        public float armor = 5f;

        [Header("Tower attack (0 damage = non-combat building)")]
        public float attackDamage = 0f;
        public float attackRange = 9f;
        [Tooltip("Attacks per second.")]
        public float attackSpeed = 1f;
        public Riftborne.Core.Combat.DamageType attackDamageType = Riftborne.Core.Combat.DamageType.Physical;

        [Header("Footprint (grid cells)")]
        public Vector2Int footprint = new Vector2Int(3, 3);

        [Header("Economy")]
        [Tooltip("Food / population added when construction completes.")]
        public int foodProvided = 0;
        [Tooltip("Workers can deposit harvested resources here once operational.")]
        public bool isResourceDropOff = false;

        [Header("Production")]
        [Tooltip("Units this building can train (empty = non-producer).")]
        public List<UnitDefinition> producibleUnits = new();

        public ResourceCost Cost => new ResourceCost(goldCost, woodCost, 0);
    }
}
