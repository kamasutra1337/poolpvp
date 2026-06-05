using Riftborne.Core.Common;
using UnityEngine;

namespace Riftborne.Gameplay.World
{
    /// <summary>
    /// Converts screen positions into world hits against the Ground and Selectable
    /// physics layers. The single place that owns screen-to-world raycasts.
    /// </summary>
    public sealed class WorldRaycaster
    {
        private const float MaxDistance = 1000f;
        private readonly Camera _camera;

        public WorldRaycaster(Camera camera) => _camera = camera;

        public bool RaycastGround(Vector2 screenPosition, out Vector3 point)
        {
            Ray ray = _camera.ScreenPointToRay(screenPosition);
            if (Physics.Raycast(ray, out RaycastHit hit, MaxDistance, GameLayers.Ground))
            {
                point = hit.point;
                return true;
            }
            point = default;
            return false;
        }

        public bool RaycastSelectable(Vector2 screenPosition, out Collider collider)
        {
            Ray ray = _camera.ScreenPointToRay(screenPosition);
            if (Physics.Raycast(ray, out RaycastHit hit, MaxDistance, GameLayers.Selectable))
            {
                collider = hit.collider;
                return true;
            }
            collider = null;
            return false;
        }
    }
}
