using Riftborne.Core.Combat;
using Riftborne.Units.Items;
using UnityEngine;

namespace Riftborne.Units.Abilities
{
    /// <summary>
    /// Data-driven ability. Active/Ultimate cast an effect (damage/heal/shield) that scales by
    /// rank and a hero attribute. Passive contributes a per-rank stat modifier while learned.
    /// Designers create assets via Assets &gt; Create &gt; Riftborne &gt; Ability Definition.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Ability Definition", fileName = "AbilityDefinition")]
    public sealed class AbilityDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string abilityId = "ability_id";
        public string displayName = "Ability";
        public AbilityKind kind = AbilityKind.Active;
        public TargetingMode targeting = TargetingMode.Unit;

        [Header("Ranks")]
        [Tooltip("4 for normal abilities, 3 for ultimates.")]
        public int maxRank = 4;
        [Tooltip("Hero level required to learn each rank, e.g. {1,3,5,7} or {6,8,10}.")]
        public int[] unlockLevels = { 1, 3, 5, 7 };
        public float[] cooldownByRank = { 10f, 9f, 8f, 7f };
        public int[] manaCostByRank = { 60, 60, 60, 60 };

        [Header("Active/Ultimate effect")]
        public AbilityEffectKind effect = AbilityEffectKind.Damage;
        public DamageType damageType = DamageType.Magic;
        [Tooltip("Base damage/heal/shield per rank.")]
        public float[] baseValueByRank = { 100f, 160f, 220f, 280f };
        public AttributeScaling scaling = new AttributeScaling { factor = 0f };
        [Tooltip("Cast range in world units (0 = self/global).")]
        public float range = 6f;
        [Tooltip("AoE radius (0 = single target).")]
        public float radius = 0f;
        [Tooltip("Pooled VFX spawned at the impact point.")]
        public GameObject vfxPrefab;

        [Header("Passive contribution (kind == Passive)")]
        public StatType passiveStat = StatType.Armor;
        public float[] passiveValueByRank = { 4f, 8f, 12f, 16f };
        [Tooltip("True if the passive value is a percent (e.g. attack speed).")]
        public bool passiveIsPercent = false;

        public bool IsUltimate => kind == AbilityKind.Ultimate;
        public bool IsPassive => kind == AbilityKind.Passive;

        public float Cooldown(int rank) => ByRank(cooldownByRank, rank, 10f);
        public int ManaCost(int rank) => Mathf.RoundToInt(ByRank(manaCostByRank, rank));
        public float BaseValue(int rank) => ByRank(baseValueByRank, rank, 0f);
        public float PassiveValue(int rank) => ByRank(passiveValueByRank, rank, 0f);

        /// <summary>Hero level required to take the given rank (1-based).</summary>
        public int RequiredLevel(int rank)
        {
            if (unlockLevels == null || unlockLevels.Length == 0) return rank;
            int i = Mathf.Clamp(rank - 1, 0, unlockLevels.Length - 1);
            return unlockLevels[i];
        }

        private static float ByRank(float[] arr, int rank, float fallback = 0f)
        {
            if (arr == null || arr.Length == 0) return fallback;
            int i = Mathf.Clamp(rank - 1, 0, arr.Length - 1);
            return arr[i];
        }

        private static int ByRank(int[] arr, int rank)
        {
            if (arr == null || arr.Length == 0) return 0;
            int i = Mathf.Clamp(rank - 1, 0, arr.Length - 1);
            return arr[i];
        }
    }
}
