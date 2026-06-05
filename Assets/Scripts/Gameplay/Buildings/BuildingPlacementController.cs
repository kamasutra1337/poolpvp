using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Input;
using Riftborne.Gameplay.World;
using UnityEngine;

namespace Riftborne.Gameplay.Buildings
{
    /// <summary>
    /// Touch-friendly building placement: a translucent ghost follows the pointer with
    /// grid snap; tap to confirm (pays the cost and starts construction). While placing,
    /// the world interaction controller stands down via <see cref="InteractionModeService"/>.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class BuildingPlacementController : MonoBehaviour, IInjectable
    {
        [SerializeField] private float gridSize = 1f;

        private GestureService _gestures;
        private WorldRaycaster _raycaster;
        private IResourceLedger _ledger;
        private BuildingFactory _factory;
        private InteractionModeService _mode;
        private IInputService _input;

        private BuildingDefinition _pending;
        private GameObject _ghost;
        private int _ownerId;
        private bool _placing;
        private bool _resetModeQueued;

        public bool IsPlacing => _placing;

        public void Inject(IServiceContainer container)
        {
            _gestures = container.Resolve<GestureService>();
            _raycaster = container.Resolve<WorldRaycaster>();
            _ledger = container.Resolve<IResourceLedger>();
            _factory = container.Resolve<BuildingFactory>();
            _mode = container.Resolve<InteractionModeService>();
            _input = container.Resolve<IInputService>();

            _gestures.Tapped += OnTapped;
        }

        private void OnDestroy()
        {
            if (_gestures != null) _gestures.Tapped -= OnTapped;
        }

        public void BeginPlacement(BuildingDefinition def, int ownerId)
        {
            CancelPlacement();
            if (def == null || def.prefab == null) return;

            _pending = def;
            _ownerId = ownerId;
            _placing = true;
            _mode.Set(InteractionMode.PlacingBuilding);

            _ghost = Instantiate(def.prefab);
            StripGhost(_ghost);
        }

        public void CancelPlacement()
        {
            if (_ghost != null) Destroy(_ghost);
            _ghost = null;
            _pending = null;
            _placing = false;
            _mode?.Set(InteractionMode.Normal);
        }

        private void Update()
        {
            // Defer the mode reset by one frame so the confirming tap is fully consumed
            // before the world interaction controller resumes (avoids a double-process).
            if (_resetModeQueued)
            {
                _resetModeQueued = false;
                _mode.Set(InteractionMode.Normal);
            }

            if (!_placing || _ghost == null) return;

            if (_input.TryGetPrimary(out PointerSample p) &&
                _raycaster.RaycastGround(p.Position, out Vector3 point))
            {
                _ghost.transform.position = Snap(point);
            }
        }

        private void OnTapped(Vector2 screenPos)
        {
            if (!_placing || _pending == null) return;
            if (!_raycaster.RaycastGround(screenPos, out Vector3 point)) return;

            // Payment and placement are atomic: only place if the spend actually succeeds.
            if (!_ledger.TrySpend(_ownerId, _pending.Cost))
            {
                Debug.LogWarning($"[Placement] Cannot afford {_pending.displayName} ({_pending.Cost}).");
                return; // stay in placement mode; player can move or cancel
            }

            _factory.Place(_pending, _ownerId, Snap(point), Quaternion.identity);

            // Tear down placement but keep PlacingBuilding mode until next frame.
            if (_ghost != null) Destroy(_ghost);
            _ghost = null;
            _pending = null;
            _placing = false;
            _resetModeQueued = true;
        }

        private Vector3 Snap(Vector3 p)
            => new Vector3(Mathf.Round(p.x / gridSize) * gridSize, p.y, Mathf.Round(p.z / gridSize) * gridSize);

        private static void StripGhost(GameObject ghost)
        {
            foreach (Collider col in ghost.GetComponentsInChildren<Collider>())
                col.enabled = false;
            foreach (MonoBehaviour mb in ghost.GetComponentsInChildren<MonoBehaviour>())
                mb.enabled = false;
        }
    }
}
