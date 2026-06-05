using System.Collections.Generic;
using Riftborne.Core.Contracts;
using Riftborne.Units.Combat;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Orders a group of combat units to attack a target.</summary>
    public sealed class AttackCommand : ICommand
    {
        private readonly IReadOnlyList<AttackComponent> _attackers;
        private readonly IDamageable _target;

        public AttackCommand(IReadOnlyList<AttackComponent> attackers, IDamageable target)
        {
            _attackers = attackers;
            _target = target;
        }

        public void Execute()
        {
            for (int i = 0; i < _attackers.Count; i++)
                _attackers[i].SetTarget(_target);
        }
    }
}
