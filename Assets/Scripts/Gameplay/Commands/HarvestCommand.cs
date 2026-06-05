using System.Collections.Generic;
using Riftborne.Core.Contracts;
using Riftborne.Units.Economy;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Sends a group of workers to harvest a resource node.</summary>
    public sealed class HarvestCommand : ICommand
    {
        private readonly IReadOnlyList<Harvester> _harvesters;
        private readonly ResourceNode _node;

        public HarvestCommand(IReadOnlyList<Harvester> harvesters, ResourceNode node)
        {
            _harvesters = harvesters;
            _node = node;
        }

        public void Execute()
        {
            for (int i = 0; i < _harvesters.Count; i++)
                _harvesters[i].AssignNode(_node);
        }
    }
}
