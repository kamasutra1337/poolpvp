using Riftborne.Core.Contracts;
using Riftborne.Units.Items;
using UnityEngine;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Uses (or consumes) an item from a hero's inventory slot.</summary>
    public sealed class UseItemCommand : ICommand
    {
        private readonly Inventory _inventory;
        private readonly int _slot;
        private readonly IDamageable _target;
        private readonly Vector3 _point;

        public UseItemCommand(Inventory inventory, int slot, IDamageable target, Vector3 point)
        {
            _inventory = inventory;
            _slot = slot;
            _target = target;
            _point = point;
        }

        public void Execute() => _inventory.TryUse(_slot, _target, _point);
    }
}
