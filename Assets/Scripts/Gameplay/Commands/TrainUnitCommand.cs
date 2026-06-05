using Riftborne.Core.Contracts;
using Riftborne.Gameplay.Buildings;
using Riftborne.Units;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Queues a unit for training at a production building.</summary>
    public sealed class TrainUnitCommand : ICommand
    {
        private readonly ProductionComponent _producer;
        private readonly UnitDefinition _unit;

        public TrainUnitCommand(ProductionComponent producer, UnitDefinition unit)
        {
            _producer = producer;
            _unit = unit;
        }

        public void Execute() => _producer.TryQueue(_unit);
    }
}
