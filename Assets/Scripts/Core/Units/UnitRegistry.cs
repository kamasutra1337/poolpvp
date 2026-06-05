using System.Collections.Generic;
using Riftborne.Core.Contracts;

namespace Riftborne.Core.Units
{
    /// <summary>
    /// Central registry of all live selectables. Lives in Core (works purely against
    /// <see cref="ISelectable"/>) so selection/box-select/AI can query the world
    /// without referencing the concrete Unit type.
    /// </summary>
    public sealed class UnitRegistry
    {
        private readonly List<ISelectable> _all = new();

        public IReadOnlyList<ISelectable> All => _all;

        public void Register(ISelectable selectable)
        {
            if (selectable != null && !_all.Contains(selectable))
                _all.Add(selectable);
        }

        public void Unregister(ISelectable selectable)
        {
            if (selectable != null)
                _all.Remove(selectable);
        }

        public ISelectable FindById(int id)
        {
            for (int i = 0; i < _all.Count; i++)
                if (_all[i].Id == id)
                    return _all[i];
            return null;
        }
    }
}
