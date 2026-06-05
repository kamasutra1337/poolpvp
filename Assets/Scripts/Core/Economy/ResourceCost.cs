using System;

namespace Riftborne.Core.Economy
{
    /// <summary>
    /// A price in Gold/Wood plus a Food (population) reservation. Value type so it can
    /// live inside ScriptableObjects and be passed by readonly reference cheaply.
    /// </summary>
    [Serializable]
    public struct ResourceCost
    {
        public int gold;
        public int wood;
        public int food;

        public ResourceCost(int gold, int wood, int food = 0)
        {
            this.gold = gold;
            this.wood = wood;
            this.food = food;
        }

        public bool IsFree => gold <= 0 && wood <= 0 && food <= 0;

        public override string ToString() => $"{gold}g {wood}w {food}f";
    }
}
