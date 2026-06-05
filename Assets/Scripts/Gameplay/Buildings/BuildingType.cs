namespace Riftborne.Gameplay.Buildings
{
    /// <summary>The Phase-2 building set. Tower combat arrives in Phase 3; tech tiers later.</summary>
    public enum BuildingType
    {
        MainBase,       // town hall: trains workers, resource drop-off, provides food
        Barracks,       // trains military units
        Tower,          // defensive structure (attacks in Phase 3)
        Workshop,       // siege / mechanical production
        MagicBuilding,  // caster / research production
        Farm            // provides food (population cap)
    }
}
