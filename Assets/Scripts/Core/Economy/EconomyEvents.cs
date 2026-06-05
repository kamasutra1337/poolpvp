namespace Riftborne.Core.Economy
{
    /// <summary>Published whenever a player's Gold/Wood/Food balance changes.</summary>
    public readonly struct ResourceChangedEvent
    {
        public readonly int OwnerId;
        public readonly ResourceSnapshot Snapshot;

        public ResourceChangedEvent(int ownerId, ResourceSnapshot snapshot)
        {
            OwnerId = ownerId;
            Snapshot = snapshot;
        }
    }

    /// <summary>Published when population usage or cap changes (drives "12/20" HUD readouts).</summary>
    public readonly struct PopulationCapChangedEvent
    {
        public readonly int OwnerId;
        public readonly int FoodUsed;
        public readonly int FoodCap;

        public PopulationCapChangedEvent(int ownerId, int foodUsed, int foodCap)
        {
            OwnerId = ownerId;
            FoodUsed = foodUsed;
            FoodCap = foodCap;
        }
    }
}
