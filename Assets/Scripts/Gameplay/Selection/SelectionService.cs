using System.Collections.Generic;
using Riftborne.Core.Contracts;
using Riftborne.Core.Events;

namespace Riftborne.Gameplay.Selection
{
    /// <summary>
    /// Owns the player's current selection set and broadcasts changes through the
    /// event bus so HUD, command card, and order systems stay in sync.
    /// </summary>
    public sealed class SelectionService
    {
        private readonly IEventBus _eventBus;
        private readonly List<ISelectable> _selected = new();
        private readonly List<int> _idBuffer = new();

        public IReadOnlyList<ISelectable> Selected => _selected;

        public SelectionService(IEventBus eventBus) => _eventBus = eventBus;

        public void Select(ISelectable selectable, bool additive = false)
        {
            if (!additive) ClearInternal();
            AddInternal(selectable);
            Publish();
        }

        public void SelectRange(IEnumerable<ISelectable> selectables, bool additive = false)
        {
            if (!additive) ClearInternal();
            foreach (var s in selectables)
                AddInternal(s);
            Publish();
        }

        public void Clear()
        {
            if (_selected.Count == 0) return;
            ClearInternal();
            Publish();
        }

        private void AddInternal(ISelectable selectable)
        {
            if (selectable == null || selectable.IsSelected) return;
            _selected.Add(selectable);
            selectable.OnSelected();
        }

        private void ClearInternal()
        {
            for (int i = 0; i < _selected.Count; i++)
                _selected[i].OnDeselected();
            _selected.Clear();
        }

        private void Publish()
        {
            _idBuffer.Clear();
            for (int i = 0; i < _selected.Count; i++)
                _idBuffer.Add(_selected[i].Id);
            _eventBus.Publish(new SelectionChangedSignal(_idBuffer));
        }
    }
}
