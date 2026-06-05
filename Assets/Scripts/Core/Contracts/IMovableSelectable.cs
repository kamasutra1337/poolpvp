namespace Riftborne.Core.Contracts
{
    /// <summary>
    /// A selectable that can also receive movement orders.
    /// Lets command code obtain an <see cref="IUnitMovement"/> without referencing
    /// the concrete Unit type in the Units assembly.
    /// </summary>
    public interface IMovableSelectable : ISelectable
    {
        IUnitMovement Movement { get; }
    }
}
