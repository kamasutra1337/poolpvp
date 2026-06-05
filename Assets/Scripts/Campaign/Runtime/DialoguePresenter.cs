using Riftborne.Campaign.Data;
using Riftborne.Core.DI;
using Riftborne.Core.Events;
using UnityEngine;

namespace Riftborne.Campaign.Runtime
{
    /// <summary>
    /// Touch-advance dialogue overlay (IMGUI for the slice). Subscribes to
    /// <see cref="DialogueRequestedEvent"/>; tap to continue, or auto-advance per line.
    /// Replaced by a Timeline/UI-Toolkit cinematic layer in a later pass.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class DialoguePresenter : MonoBehaviour, IInjectable
    {
        private IEventBus _eventBus;
        private DialogueDefinition _current;
        private int _lineIndex;
        private float _lineTimer;
        private bool _active;

        public void Inject(IServiceContainer container)
        {
            _eventBus = container.Resolve<IEventBus>();
            _eventBus.Subscribe<DialogueRequestedEvent>(OnDialogueRequested);
        }

        private void OnDestroy()
        {
            if (_eventBus != null) _eventBus.Unsubscribe<DialogueRequestedEvent>(OnDialogueRequested);
        }

        private void OnDialogueRequested(DialogueRequestedEvent e)
        {
            _current = e.Dialogue;
            _lineIndex = 0;
            _lineTimer = 0f;
            _active = _current != null && _current.lines != null && _current.lines.Length > 0;
        }

        private void Update()
        {
            if (!_active) return;

            DialogueLine line = _current.lines[_lineIndex];
            if (line.autoAdvanceSeconds > 0f)
            {
                _lineTimer += Time.unscaledDeltaTime;
                if (_lineTimer >= line.autoAdvanceSeconds) { Advance(); return; }
            }

            if (Tapped()) Advance();
        }

        private void Advance()
        {
            _lineIndex++;
            _lineTimer = 0f;
            if (_lineIndex >= _current.lines.Length) _active = false;
        }

        private static bool Tapped()
        {
            if (UnityEngine.Input.GetMouseButtonDown(0)) return true;
            return UnityEngine.Input.touchCount > 0
                && UnityEngine.Input.GetTouch(0).phase == TouchPhase.Began;
        }

        private void OnGUI()
        {
            if (!_active) return;

            DialogueLine line = _current.lines[_lineIndex];
            float w = Screen.width * 0.8f;
            float h = 120f;
            var rect = new Rect((Screen.width - w) * 0.5f, Screen.height - h - 20f, w, h);

            GUILayout.BeginArea(rect, GUI.skin.box);
            if (!string.IsNullOrEmpty(line.speaker)) GUILayout.Label($"<b>{line.speaker}</b>");
            GUILayout.Label(line.text);
            GUILayout.FlexibleSpace();
            GUILayout.Label("<i>tap to continue ▶</i>");
            GUILayout.EndArea();
        }
    }
}
