using Riftborne.Core.Contracts;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Buildings;
using UnityEngine;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>
    /// Pays for and places a building at a given position (non-interactive). Used by the AI and
    /// scripted setups — the player's interactive placement goes through BuildingPlacementController.
    /// </summary>
    public sealed class PlaceBuildingCommand : ICommand
    {
        private readonly BuildingFactory _factory;
        private readonly IResourceLedger _ledger;
        private readonly BuildingDefinition _definition;
        private readonly int _ownerId;
        private readonly Vector3 _position;

        public PlaceBuildingCommand(BuildingFactory factory, IResourceLedger ledger,
            BuildingDefinition definition, int ownerId, Vector3 position)
        {
            _factory = factory;
            _ledger = ledger;
            _definition = definition;
            _ownerId = ownerId;
            _position = position;
        }

        public void Execute()
        {
            if (_definition == null) return;
            if (!_ledger.TrySpend(_ownerId, _definition.Cost)) return;
            _factory.Place(_definition, _ownerId, _position, Quaternion.identity);
        }
    }
}
