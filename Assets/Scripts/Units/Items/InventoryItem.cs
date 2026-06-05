using Riftborne.Core.Combat;

namespace Riftborne.Units.Items
{
    /// <summary>Runtime state for one occupied inventory slot (definition + stack + per-use cooldown).</summary>
    public sealed class InventoryItem
    {
        public ItemDefinition Definition { get; }
        public int Stack { get; private set; }
        public CooldownTimer Cooldown { get; } = new();

        public InventoryItem(ItemDefinition definition, int stack = 1)
        {
            Definition = definition;
            Stack = stack;
        }

        public bool CanStackMore => Definition.IsStackable && Stack < Definition.maxStack;

        public void AddStack(int amount) => Stack += amount;

        /// <summary>Decrements the stack on consume; returns true when the slot is now empty.</summary>
        public bool ConsumeOne()
        {
            Stack--;
            return Stack <= 0;
        }
    }
}
