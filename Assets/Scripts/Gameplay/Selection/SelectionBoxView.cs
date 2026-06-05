using Riftborne.Core.DI;
using Riftborne.Gameplay.Input;
using UnityEngine;

namespace Riftborne.Gameplay.Selection
{
    /// <summary>
    /// Draws the drag-selection rectangle with IMGUI (zero-setup, good enough for the
    /// prototype). Phase 7 replaces this with a UI Toolkit / uGUI overlay for batching.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class SelectionBoxView : MonoBehaviour, IInjectable
    {
        [SerializeField] private Color fill = new Color(0.30f, 0.80f, 1f, 0.15f);
        [SerializeField] private Color border = new Color(0.30f, 0.80f, 1f, 0.85f);

        private GestureService _gestures;
        private Texture2D _pixel;
        private bool _active;
        private Vector2 _start;
        private Vector2 _current;

        public void Inject(IServiceContainer container)
        {
            _gestures = container.Resolve<GestureService>();
            _gestures.DragStarted += OnStart;
            _gestures.DragUpdated += OnUpdate;
            _gestures.DragEnded += OnEnd;

            _pixel = new Texture2D(1, 1);
            _pixel.SetPixel(0, 0, Color.white);
            _pixel.Apply();
        }

        private void OnDestroy()
        {
            if (_gestures != null)
            {
                _gestures.DragStarted -= OnStart;
                _gestures.DragUpdated -= OnUpdate;
                _gestures.DragEnded -= OnEnd;
            }
            if (_pixel != null) Destroy(_pixel);
        }

        private void OnStart(Vector2 p) { _active = true; _start = p; _current = p; }
        private void OnUpdate(Vector2 p) => _current = p;
        private void OnEnd(Rect _) => _active = false;

        private void OnGUI()
        {
            if (!_active || _pixel == null) return;

            // Screen space is y-up; IMGUI is y-down.
            float y0 = Screen.height - _start.y;
            float y1 = Screen.height - _current.y;
            Rect r = Rect.MinMaxRect(
                Mathf.Min(_start.x, _current.x), Mathf.Min(y0, y1),
                Mathf.Max(_start.x, _current.x), Mathf.Max(y0, y1));

            Color prev = GUI.color;
            GUI.color = fill;
            GUI.DrawTexture(r, _pixel);

            GUI.color = border;
            GUI.DrawTexture(new Rect(r.xMin, r.yMin, r.width, 1f), _pixel);
            GUI.DrawTexture(new Rect(r.xMin, r.yMax - 1f, r.width, 1f), _pixel);
            GUI.DrawTexture(new Rect(r.xMin, r.yMin, 1f, r.height), _pixel);
            GUI.DrawTexture(new Rect(r.xMax - 1f, r.yMin, 1f, r.height), _pixel);
            GUI.color = prev;
        }
    }
}
