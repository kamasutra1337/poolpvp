using Riftborne.Core.Contracts;
using Riftborne.Gameplay.Buildings;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Enters building-placement mode for a definition (player then taps to confirm).</summary>
    public sealed class BuildCommand : ICommand
    {
        private readonly BuildingPlacementController _placement;
        private readonly BuildingDefinition _definition;
        private readonly int _ownerId;

        public BuildCommand(BuildingPlacementController placement, BuildingDefinition definition, int ownerId)
        {
            _placement = placement;
            _definition = definition;
            _ownerId = ownerId;
        }

        public void Execute() => _placement.BeginPlacement(_definition, _ownerId);
    }
}
