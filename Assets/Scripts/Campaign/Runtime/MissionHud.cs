using System.Collections.Generic;
using Riftborne.Campaign.Data;
using Riftborne.Core.DI;
using Riftborne.Core.Events;
using UnityEngine;

namespace Riftborne.Campaign.Runtime
{
    /// <summary>
    /// Objective tracker + timer + win/lose banner (IMGUI for the slice). Pure event subscriber:
    /// it never polls the mission state.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class MissionHud : MonoBehaviour, IInjectable
    {
        private readonly List<ObjectiveStateChangedEvent> _objectives = new();

        private IEventBus _eventBus;
        private string _title;
        private float _elapsed;
        private bool _running;
        private bool _ended;
        private bool _won;
        private int _stars;

        public void Inject(IServiceContainer container)
        {
            _eventBus = container.Resolve<IEventBus>();
            _eventBus.Subscribe<MissionStartedEvent>(OnStarted);
            _eventBus.Subscribe<ObjectiveStateChangedEvent>(OnObjectiveChanged);
            _eventBus.Subscribe<MissionEndedEvent>(OnEnded);
        }

        private void OnDestroy()
        {
            if (_eventBus == null) return;
            _eventBus.Unsubscribe<MissionStartedEvent>(OnStarted);
            _eventBus.Unsubscribe<ObjectiveStateChangedEvent>(OnObjectiveChanged);
            _eventBus.Unsubscribe<MissionEndedEvent>(OnEnded);
        }

        private void OnStarted(MissionStartedEvent e)
        {
            _title = e.Title;
            _elapsed = 0f;
            _running = true;
            _ended = false;
            _objectives.Clear();
        }

        private void OnObjectiveChanged(ObjectiveStateChangedEvent e)
        {
            for (int i = 0; i < _objectives.Count; i++)
            {
                if (_objectives[i].Index == e.Index) { _objectives[i] = e; return; }
            }
            _objectives.Add(e);
        }

        private void OnEnded(MissionEndedEvent e)
        {
            _running = false;
            _ended = true;
            _won = e.Won;
            _stars = e.Stars;
            _elapsed = e.ElapsedSeconds;
        }

        private void Update()
        {
            if (_running) _elapsed += Time.unscaledDeltaTime;
        }

        private void OnGUI()
        {
            if (_title == null) return;

            DrawTracker();
            if (_ended) DrawBanner();
        }

        private void DrawTracker()
        {
            var rect = new Rect(Screen.width - 270f, 10f, 260f, 30f + _objectives.Count * 22f);
            GUILayout.BeginArea(rect, GUI.skin.box);
            GUILayout.Label($"<b>{_title}</b>   {FormatTime(_elapsed)}");
            for (int i = 0; i < _objectives.Count; i++)
            {
                ObjectiveStateChangedEvent o = _objectives[i];
                string mark = o.State switch
                {
                    ObjectiveState.Completed => "[x]",
                    ObjectiveState.Failed => "[!]",
                    _ => "[ ]"
                };
                string bonus = o.Optional ? " (bonus)" : "";
                GUILayout.Label($"{mark} {o.Label}{bonus}");
            }
            GUILayout.EndArea();
        }

        private void DrawBanner()
        {
            var rect = new Rect(Screen.width * 0.5f - 150f, Screen.height * 0.5f - 50f, 300f, 100f);
            GUILayout.BeginArea(rect, GUI.skin.box);
            GUILayout.Label(_won ? "<b>VICTORY</b>" : "<b>DEFEAT</b>");
            if (_won) GUILayout.Label($"Stars: {_stars}/3   Time: {FormatTime(_elapsed)}");
            GUILayout.EndArea();
        }

        private static string FormatTime(float seconds)
        {
            int s = Mathf.Max(0, Mathf.FloorToInt(seconds));
            return $"{s / 60:00}:{s % 60:00}";
        }
    }
}
