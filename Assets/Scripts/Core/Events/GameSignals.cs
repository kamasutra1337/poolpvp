using System.Collections.Generic;
using UnityEngine;

namespace Riftborne.Core.Events
{
    /// <summary>Raised whenever the player's selection set changes. Carries unit ids only (no hard refs).</summary>
    public readonly struct SelectionChangedSignal
    {
        public readonly IReadOnlyList<int> SelectedIds;
        public SelectionChangedSignal(IReadOnlyList<int> selectedIds) => SelectedIds = selectedIds;
    }

    /// <summary>Raised when a move order is issued to the current selection.</summary>
    public readonly struct MoveOrderSignal
    {
        public readonly Vector3 Destination;
        public readonly int UnitCount;
        public MoveOrderSignal(Vector3 destination, int unitCount)
        {
            Destination = destination;
            UnitCount = unitCount;
        }
    }

    /// <summary>Raised when a unit enters the world (spawned or scene-placed).</summary>
    public readonly struct UnitSpawnedSignal
    {
        public readonly int UnitId;
        public readonly int OwnerId;
        public UnitSpawnedSignal(int unitId, int ownerId)
        {
            UnitId = unitId;
            OwnerId = ownerId;
        }
    }
}
