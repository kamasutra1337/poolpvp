using Riftborne.Core.Contracts;
using UnityEngine;
using UnityEngine.AI;

namespace Riftborne.Units.Movement
{
    /// <summary>
    /// Production movement backend using Unity's NavMesh.
    /// Requires the AI Navigation package and a baked NavMesh in the scene.
    /// </summary>
    [RequireComponent(typeof(NavMeshAgent))]
    [DisallowMultipleComponent]
    public sealed class NavMeshUnitMovement : MonoBehaviour, IUnitMovement
    {
        private NavMeshAgent _agent;

        private void Awake() => _agent = GetComponent<NavMeshAgent>();

        public bool HasReachedDestination =>
            !_agent.pathPending &&
            _agent.remainingDistance <= _agent.stoppingDistance &&
            (!_agent.hasPath || _agent.velocity.sqrMagnitude < 0.01f);

        public Vector3 Velocity => _agent.velocity;

        public void MoveTo(Vector3 destination)
        {
            if (_agent.isOnNavMesh)
                _agent.SetDestination(destination);
        }

        public void Stop()
        {
            if (_agent.isOnNavMesh && _agent.hasPath)
                _agent.ResetPath();
        }

        public void Warp(Vector3 position)
        {
            if (_agent.isOnNavMesh) _agent.Warp(position);
            else transform.position = position;
        }

        public void SetSpeed(float speed) => _agent.speed = speed;
    }
}
