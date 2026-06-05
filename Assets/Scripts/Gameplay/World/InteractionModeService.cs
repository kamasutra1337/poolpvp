namespace Riftborne.Gameplay.World
{
    public enum InteractionMode { Normal, PlacingBuilding, CastingAbility }

    /// <summary>
    /// Shared flag so input consumers (selection vs building placement) don't fight over
    /// the same tap. Placement raises <see cref="InteractionMode.PlacingBuilding"/>;
    /// the world interaction controller stands down while it's set.
    /// </summary>
    public sealed class InteractionModeService
    {
        public InteractionMode Mode { get; private set; } = InteractionMode.Normal;

        public void Set(InteractionMode mode) => Mode = mode;
    }
}
