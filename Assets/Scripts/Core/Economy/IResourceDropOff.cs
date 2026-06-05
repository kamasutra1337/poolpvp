using UnityEngine;

namespace Riftborne.Core.Economy
{
    /// <summary>
    /// A place workers deliver harvested resources (a town hall / depot). Declared in
    /// Core so the Harvester (Units) never references the Building type (Gameplay) —
    /// keeping the dependency graph acyclic.
    /// </summary>
    public interface IResourceDropOff
    {
        int OwnerId { get; }
        Vector3 Position { get; }
        bool IsOperational { get; }
        bool Accepts(ResourceType type);
    }
}
