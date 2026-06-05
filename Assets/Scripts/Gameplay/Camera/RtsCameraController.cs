using Riftborne.Core.DI;
using Riftborne.Gameplay.Input;
using UnityEngine;

namespace Riftborne.Gameplay.Camera
{
    /// <summary>
    /// Drives the RTS camera rig. The rig is a pivot on the ground; the actual
    /// camera is a child offset back/up at <see cref="CameraSettings.pitchAngle"/>.
    /// Two-finger pan moves the pivot, pinch changes height, mouse edges pan on desktop.
    /// Reacts to <see cref="GestureService"/> events; applies motion in LateUpdate.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class RtsCameraController : MonoBehaviour, IInjectable
    {
        [SerializeField] private CameraSettings settings;
        [Tooltip("Pivot that slides across the map (defaults to this transform).")]
        [SerializeField] private Transform pivot;
        [Tooltip("The actual camera transform offset from the pivot.")]
        [SerializeField] private UnityEngine.Camera targetCamera;

        private GestureService _gestures;
        private float _zoom = 0.5f;          // normalised 0..1
        private Vector2 _pendingPan;
        private float _pendingZoom;

        public void Inject(IServiceContainer container)
        {
            _gestures = container.Resolve<GestureService>();
            _gestures.Panned += OnPanned;
            _gestures.Pinched += OnPinched;

            if (pivot == null) pivot = transform;
            if (targetCamera == null) targetCamera = GetComponentInChildren<UnityEngine.Camera>();

            ApplyZoom(immediate: true);
        }

        private void OnDestroy()
        {
            if (_gestures == null) return;
            _gestures.Panned -= OnPanned;
            _gestures.Pinched -= OnPinched;
        }

        // Grab-the-world: dragging two fingers right should slide the world right,
        // so the camera moves the opposite way.
        private void OnPanned(Vector2 deltaPixels) => _pendingPan += -deltaPixels * settings.panSpeed;

        // Pinch out (fingers apart, positive delta) zooms in (reduces height).
        private void OnPinched(float deltaPixels) => _pendingZoom -= deltaPixels * settings.zoomSpeed * 0.01f;

        private void LateUpdate()
        {
            if (settings == null || pivot == null) return;

            ApplyPan(_pendingPan);
            _pendingPan = Vector2.zero;

            _zoom = Mathf.Clamp01(_zoom + _pendingZoom);
            _pendingZoom = 0f;
            ApplyZoom(immediate: false);

            EdgePan();
        }

        private void ApplyPan(Vector2 screenDelta)
        {
            if (screenDelta == Vector2.zero) return;
            Vector3 fwd = Flatten(Forward());
            Vector3 right = Flatten(Right());
            MovePivot(right * screenDelta.x + fwd * screenDelta.y);
        }

        private void ApplyZoom(bool immediate)
        {
            float height = Mathf.Lerp(settings.minHeight, settings.maxHeight, _zoom);
            float rad = settings.pitchAngle * Mathf.Deg2Rad;
            Vector3 localOffset = new Vector3(0f, Mathf.Sin(rad), -Mathf.Cos(rad)) * height;
            Vector3 desired = pivot.position + localOffset;

            Transform camT = targetCamera != null ? targetCamera.transform : transform;
            camT.position = immediate
                ? desired
                : Vector3.Lerp(camT.position, desired, Time.deltaTime * settings.zoomLerp);
            camT.rotation = Quaternion.Euler(settings.pitchAngle, 0f, 0f);
        }

        private void EdgePan()
        {
#if UNITY_EDITOR || UNITY_STANDALONE
            Vector2 mp = UnityEngine.Input.mousePosition;
            float w = Screen.width, h = Screen.height, m = settings.edgePanMargin;
            Vector2 dir = Vector2.zero;
            if (mp.x <= w * m) dir.x = -1f; else if (mp.x >= w * (1f - m)) dir.x = 1f;
            if (mp.y <= h * m) dir.y = -1f; else if (mp.y >= h * (1f - m)) dir.y = 1f;
            if (dir == Vector2.zero) return;

            Vector3 fwd = Flatten(Forward());
            Vector3 right = Flatten(Right());
            MovePivot((right * dir.x + fwd * dir.y) * settings.edgePanSpeed * Time.deltaTime);
#endif
        }

        private void MovePivot(Vector3 worldDelta)
        {
            Vector3 p = pivot.position + worldDelta;
            p.x = Mathf.Clamp(p.x, settings.mapMin.x, settings.mapMax.x);
            p.z = Mathf.Clamp(p.z, settings.mapMin.y, settings.mapMax.y);
            pivot.position = p;
        }

        private Vector3 Forward() => targetCamera != null ? targetCamera.transform.forward : transform.forward;
        private Vector3 Right() => targetCamera != null ? targetCamera.transform.right : transform.right;

        private static Vector3 Flatten(Vector3 v)
        {
            v.y = 0f;
            return v.sqrMagnitude > 0.0001f ? v.normalized : Vector3.forward;
        }
    }
}
