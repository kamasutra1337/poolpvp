namespace Riftborne.Core.Economy
{
    /// <summary>Immutable read of a player's economy at a moment in time (handed to UI/AI).</summary>
    public readonly struct ResourceSnapshot
    {
        public readonly int Gold;
        public readonly int Wood;
        public readonly int FoodUsed;
        public readonly int FoodCap;

        public ResourceSnapshot(int gold, int wood, int foodUsed, int foodCap)
        {
            Gold = gold;
            Wood = wood;
            FoodUsed = foodUsed;
            FoodCap = foodCap;
        }

        public int FoodAvailable => FoodCap - FoodUsed;
    }
}
