using UnityEngine;

namespace Riftborne.Core.Contracts
{
    /// <summary>
    /// Movement abstraction so gameplay/command code is agnostic of the backend
    /// (NavMesh agent now, flow-field or DOTS pathing later — Strategy pattern).
    /// </summary>
    public interface IUnitMovement
    {
        bool HasReachedDestination { get; }
        Vector3 Velocity { get; }
        void MoveTo(Vector3 destination);
        void Stop();
        void Warp(Vector3 position);
        void SetSpeed(float speed);
    }
}
