using Riftborne.Units.Abilities;
using UnityEngine;

namespace Riftborne.Units.Items
{
    /// <summary>
    /// Data-driven item. Stat modifiers apply while held; an optional granted active is
    /// cast on use. Designers create assets via Assets &gt; Create &gt; Riftborne &gt; Item Definition.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Item Definition", fileName = "ItemDefinition")]
    public sealed class ItemDefinition : ScriptableObject
    {
        [Header("Identity")]
        public string itemId = "item_id";
        public string displayName = "Item";
        public ItemCategory category = ItemCategory.Artifact;
        public ItemRarity rarity = ItemRarity.Common;

        [Header("Cost")]
        public int goldCost = 100;
        public int woodCost = 0;
        [Tooltip("1 for gear, up to 5 for consumables.")]
        public int maxStack = 1;

        [Header("Passive stat modifiers (while held)")]
        public StatModifier[] modifiers;

        [Header("Effect")]
        public ItemEffectType effectType = ItemEffectType.None;
        [Tooltip("Per-use cooldown in seconds (0.5 global anti-spam minimum).")]
        public float activeCooldown = 0.5f;
        [Tooltip("Ability cast on use (active items / consumables).")]
        public AbilityDefinition grantedActive;

        public bool IsConsumable => category == ItemCategory.Consumable;
        public bool IsStackable => maxStack > 1;
    }
}
