using UnityEngine;

namespace Riftborne.Gameplay.Camera
{
    /// <summary>
    /// Designer-tunable RTS camera parameters. Create one via
    /// Assets &gt; Create &gt; Riftborne &gt; Camera Settings and assign it on the rig.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Camera Settings", fileName = "CameraSettings")]
    public sealed class CameraSettings : ScriptableObject
    {
        [Header("Pan")]
        [Tooltip("World units moved per pixel of two-finger pan.")]
        public float panSpeed = 0.04f;
        [Tooltip("World units/second when the mouse hits a screen edge (editor/desktop).")]
        public float edgePanSpeed = 22f;
        [Range(0f, 0.2f)] public float edgePanMargin = 0.025f;

        [Header("Zoom (camera height range)")]
        public float minHeight = 12f;
        public float maxHeight = 46f;
        [Tooltip("Zoom change per pixel of pinch.")]
        public float zoomSpeed = 0.6f;
        [Tooltip("Higher = snappier zoom interpolation.")]
        public float zoomLerp = 12f;

        [Header("Map bounds (XZ clamp for the pivot)")]
        public Vector2 mapMin = new Vector2(-60f, -60f);
        public Vector2 mapMax = new Vector2(60f, 60f);

        [Header("Rig")]
        [Range(35f, 80f)] public float pitchAngle = 55f;
    }
}
