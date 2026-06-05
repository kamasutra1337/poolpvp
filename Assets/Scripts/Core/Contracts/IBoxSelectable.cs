namespace Riftborne.Core.Contracts
{
    /// <summary>
    /// Marker for selectables that drag-box selection should pick up (mobile units).
    /// Buildings are <see cref="ISelectable"/> (tap-selectable) but NOT box-selectable,
    /// matching standard RTS behaviour.
    /// </summary>
    public interface IBoxSelectable : ISelectable
    {
    }
}
