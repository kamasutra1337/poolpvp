using Riftborne.Core.Combat;
using UnityEngine;

namespace Riftborne.Units
{
    /// <summary>
    /// Data-driven unit blueprint. Designers create assets via
    /// Assets &gt; Create &gt; Riftborne &gt; Unit Definition. Combat tuning lives in data,
    /// never in code — the Unit MonoBehaviour reads runtime stats from this.
    /// Not sealed: <c>HeroDefinition</c> extends it.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Unit Definition", fileName = "UnitDefinition")]
    public class UnitDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string id = "unit_id";
        public string displayName = "Unit";
        public UnitType unitType = UnitType.Melee;
        [Tooltip("Visual prefab. Must have a Collider on the 'Selectable' layer.")]
        public GameObject prefab;

        [Header("Combat")]
        public float maxHealth = 100f;
        public float damage = 12f;
        public float armor = 1f;
        [Tooltip("Attacks per second.")]
        public float attackSpeed = 1.2f;
        public float attackRange = 2.5f;
        public DamageType attackDamageType = DamageType.Physical;

        [Header("Movement")]
        public float moveSpeed = 5f;
        public float acceleration = 16f;

        [Header("Cost & Production")]
        public int goldCost = 75;
        public int woodCost = 0;
        public int foodCost = 1;
        [Tooltip("Train/build time in seconds.")]
        public float buildTime = 12f;

        [Header("Combat rewards")]
        [Tooltip("Base XP granted to the killer's nearby heroes.")]
        public int xpBounty = 40;
    }
}
