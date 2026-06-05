using Riftborne.Core.Contracts;
using Riftborne.Units.Abilities;
using UnityEngine;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>Casts a hero ability at a target unit and/or ground point.</summary>
    public sealed class CastAbilityCommand : ICommand
    {
        private readonly AbilityBook _book;
        private readonly int _index;
        private readonly IDamageable _target;
        private readonly Vector3 _point;

        public CastAbilityCommand(AbilityBook book, int index, IDamageable target, Vector3 point)
        {
            _book = book;
            _index = index;
            _target = target;
            _point = point;
        }

        public void Execute() => _book.TryCast(_index, _target, _point);
    }
}
