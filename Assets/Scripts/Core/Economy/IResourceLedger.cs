namespace Riftborne.Core.Economy
{
    /// <summary>
    /// Per-player economy authority. The single source of truth for Gold/Wood and
    /// Food (population). All spend/earn flows route through here so Phase 6 can make
    /// it server-authoritative without touching call sites.
    ///
    /// Food model: a unit's Food is consumed when it spawns (<see cref="ConsumeFood"/>)
    /// and released when it dies/despawns (<see cref="ReleaseFood"/>), so FoodUsed always
    /// equals the living population. Production checks availability at queue time but does
    /// not reserve Food on the ledger.
    /// </summary>
    public interface IResourceLedger
    {
        void RegisterPlayer(int ownerId, int gold, int wood, int foodCap);
        bool IsRegistered(int ownerId);
        ResourceSnapshot Get(int ownerId);

        bool CanAfford(int ownerId, in ResourceCost cost);

        /// <summary>Deducts Gold/Wood (and reserves Food if cost.food &gt; 0). Returns false if unaffordable.</summary>
        bool TrySpend(int ownerId, in ResourceCost cost);

        /// <summary>Returns a previously spent cost (e.g. cancelled production).</summary>
        void Refund(int ownerId, in ResourceCost cost);

        void Add(int ownerId, ResourceType type, int amount);
        void AddFoodCap(int ownerId, int delta);

        /// <summary>Sets a per-player multiplier applied to gathered income (AI difficulty handicap).</summary>
        void SetGatherMultiplier(int ownerId, float multiplier);

        /// <summary>Consumes Food when a unit enters play (no cap check — the unit already exists).</summary>
        void ConsumeFood(int ownerId, int food);

        /// <summary>Frees Food when a unit dies/disbands.</summary>
        void ReleaseFood(int ownerId, int food);
    }
}
