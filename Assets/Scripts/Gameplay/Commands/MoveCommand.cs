using System.Collections.Generic;
using Riftborne.Core.Contracts;
using UnityEngine;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>
    /// Moves a set of units to a destination, spreading them into a simple square
    /// formation so they don't pile onto a single point.
    /// </summary>
    public sealed class MoveCommand : ICommand
    {
        private const float Spacing = 2f;

        private readonly IReadOnlyList<IUnitMovement> _movers;
        private readonly Vector3 _destination;

        public MoveCommand(IReadOnlyList<IUnitMovement> movers, Vector3 destination)
        {
            _movers = movers;
            _destination = destination;
        }

        public void Execute()
        {
            int count = _movers.Count;
            if (count == 0) return;

            if (count == 1)
            {
                _movers[0].MoveTo(_destination);
                return;
            }

            int perRow = Mathf.CeilToInt(Mathf.Sqrt(count));
            float half = perRow * 0.5f;

            for (int i = 0; i < count; i++)
            {
                int row = i / perRow;
                int col = i % perRow;
                var offset = new Vector3((col - half) * Spacing, 0f, (row - half) * Spacing);
                _movers[i].MoveTo(_destination + offset);
            }
        }
    }
}
