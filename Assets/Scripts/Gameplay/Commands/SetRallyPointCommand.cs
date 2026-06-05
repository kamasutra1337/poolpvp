using Riftborne.Core.Contracts;
using Riftborne.Gameplay.Buildings;
using UnityEngine;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Sets where newly trained units gather after spawning.</summary>
    public sealed class SetRallyPointCommand : ICommand
    {
        private readonly ProductionComponent _producer;
        private readonly Vector3 _point;

        public SetRallyPointCommand(ProductionComponent producer, Vector3 point)
        {
            _producer = producer;
            _point = point;
        }

        public void Execute() => _producer.SetRallyPoint(_point);
    }
}
