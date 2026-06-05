using UnityEngine;

namespace Riftborne.Core.Contracts
{
    /// <summary>
    /// Anything the player can select (units now; buildings/heroes in later phases).
    /// Lives in Core so both Gameplay (selection) and Units (implementers) depend
    /// only on the contract, never on each other.
    /// </summary>
    public interface ISelectable
    {
        int Id { get; }
        int OwnerId { get; }
        Transform Transform { get; }
        bool IsSelected { get; }
        void OnSelected();
        void OnDeselected();
    }
}
