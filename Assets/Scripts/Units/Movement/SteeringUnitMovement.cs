using Riftborne.Core.Contracts;
using UnityEngine;

namespace Riftborne.Units.Movement
{
    /// <summary>
    /// Zero-setup fallback movement (no NavMesh required) so the prototype runs the
    /// instant you drop a unit in the scene. Simple seek-and-arrive on the XZ plane.
    /// Swap to <see cref="NavMeshUnitMovement"/> once a NavMesh is baked.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class SteeringUnitMovement : MonoBehaviour, IUnitMovement
    {
        [SerializeField] private float arriveThreshold = 0.15f;
        [SerializeField] private float turnSpeed = 12f;

        private float _speed = 5f;
        private Vector3 _destination;
        private bool _hasDestination;
        private Vector3 _velocity;

        public bool HasReachedDestination => !_hasDestination;
        public Vector3 Velocity => _velocity;

        public void MoveTo(Vector3 destination)
        {
            _destination = destination;
            _hasDestination = true;
        }

        public void Stop()
        {
            _hasDestination = false;
            _velocity = Vector3.zero;
        }

        public void Warp(Vector3 position) => transform.position = position;

        public void SetSpeed(float speed) => _speed = speed;

        private void Update()
        {
            if (!_hasDestination) return;

            Vector3 pos = transform.position;
            Vector3 target = new Vector3(_destination.x, pos.y, _destination.z);
            Vector3 to = target - pos;
            float distance = to.magnitude;

            if (distance <= arriveThreshold)
            {
                _hasDestination = false;
                _velocity = Vector3.zero;
                return;
            }

            Vector3 dir = to / distance;
            _velocity = dir * _speed;
            transform.position = pos + _velocity * Time.deltaTime;
            transform.rotation = Quaternion.Slerp(
                transform.rotation, Quaternion.LookRotation(dir), turnSpeed * Time.deltaTime);
        }
    }
}
