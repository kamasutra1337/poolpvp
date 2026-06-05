namespace Riftborne.Core.Economy
{
    /// <summary>
    /// Read/cancel surface for a building's training queue, consumed by HUD presenters.
    /// The concrete enqueue API (which takes a UnitDefinition) lives in the Gameplay
    /// implementation so Core stays unit-agnostic.
    /// </summary>
    public interface IProductionQueue
    {
        int Count { get; }
        int Capacity { get; }

        /// <summary>Progress of the item currently training, 0..1.</summary>
        float ActiveProgress01 { get; }

        void CancelActive();
        void CancelAt(int index);
    }
}
