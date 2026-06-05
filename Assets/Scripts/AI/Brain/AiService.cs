using System.Collections.Generic;
using Riftborne.AI.Data;
using Riftborne.Core.Economy;
using Riftborne.Core.Lifecycle;
using Riftborne.Core.Units;
using Riftborne.Gameplay.Buildings;
using Riftborne.Gameplay.Commands;
using Riftborne.Units.Economy;
using UnityEngine;

namespace Riftborne.AI.Brain
{
    /// <summary>
    /// Owns and ticks all AI brains. Registered as a singleton and driven by the bootstrap tick
    /// loop. Spawn an opponent via <see cref="RegisterAi"/> (see AiBootstrapper).
    /// </summary>
    public sealed class AiService : ITickable
    {
        private readonly List<AiBrain> _brains = new();
        private readonly CommandService _commands;
        private readonly IResourceLedger _ledger;
        private readonly BuildingFactory _buildingFactory;
        private readonly AiSnapshotBuilder _builder;

        public AiService(CommandService commands, IResourceLedger ledger,
            UnitRegistry registry, BuildingFactory buildingFactory)
        {
            _commands = commands;
            _ledger = ledger;
            _buildingFactory = buildingFactory;
            _builder = new AiSnapshotBuilder(registry, ledger);
        }

        public void RegisterAi(int ownerId, AiProfile profile, Vector3 basePosition)
        {
            var context = new AiContext
            {
                OwnerId = ownerId,
                Profile = profile,
                BasePosition = basePosition,
                Commands = _commands,
                Ledger = _ledger,
                BuildingFactory = _buildingFactory,
                Nodes = Object.FindObjectsByType<ResourceNode>(FindObjectsSortMode.None),
            };
            _brains.Add(new AiBrain(context, _builder));
        }

        public void Tick(float deltaTime)
        {
            for (int i = 0; i < _brains.Count; i++)
                _brains[i].Tick(deltaTime);
        }
    }
}
