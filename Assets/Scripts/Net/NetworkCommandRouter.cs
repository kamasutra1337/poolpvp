using System.Collections.Generic;
using Riftborne.Core.Contracts;
using Riftborne.Core.Units;
using Riftborne.Gameplay.Commands;
using Riftborne.Units.Combat;
using UnityEngine;

namespace Riftborne.Net
{
    /// <summary>
    /// Host-side apply path: turns a received <see cref="NetCommand"/> back into the existing local
    /// command objects and executes them through <see cref="CommandService"/> — validating that the
    /// referenced units actually belong to the issuing player (design §4/§6). Units are resolved by
    /// id via <see cref="UnitRegistry"/>, so this is identical on any peer.
    ///
    /// Unit-order commands (Move/Attack/Stop) are fully implemented; Produce/Build/CastAbility need a
    /// DefinitionId catalog and are a documented next step.
    /// </summary>
    public sealed class NetworkCommandRouter
    {
        private readonly UnitRegistry _registry;
        private readonly CommandService _commands;

        private readonly List<IUnitMovement> _movers = new();
        private readonly List<AttackComponent> _attackers = new();

        public NetworkCommandRouter(UnitRegistry registry, CommandService commands)
        {
            _registry = registry;
            _commands = commands;
        }

        public void Apply(NetCommand cmd)
        {
            switch (cmd.Type)
            {
                case NetCommandType.Move:
                case NetCommandType.AttackMove:
                    ApplyMove(cmd);
                    break;
                case NetCommandType.Attack:
                    ApplyAttack(cmd);
                    break;
                case NetCommandType.Stop:
                    ApplyStop(cmd);
                    break;
                default:
                    Debug.LogWarning($"[NetworkCommandRouter] {cmd.Type} not yet implemented (needs a DefinitionId catalog).");
                    break;
            }
        }

        private void ApplyMove(NetCommand cmd)
        {
            _movers.Clear();
            if (cmd.Selection != null)
                for (int i = 0; i < cmd.Selection.Length; i++)
                    if (OwnedSelectable(cmd.Selection[i], cmd.OwnerPlayer) is IMovableSelectable m && m.Movement != null)
                        _movers.Add(m.Movement);

            if (_movers.Count > 0) _commands.Issue(new MoveCommand(_movers, cmd.TargetPos));
        }

        private void ApplyAttack(NetCommand cmd)
        {
            if (_registry.FindById(cmd.TargetUnitId) is not IDamageable target) return;

            _attackers.Clear();
            if (cmd.Selection != null)
                for (int i = 0; i < cmd.Selection.Length; i++)
                {
                    ISelectable s = OwnedSelectable(cmd.Selection[i], cmd.OwnerPlayer);
                    if (s != null && s.Transform.TryGetComponent(out AttackComponent attacker))
                        _attackers.Add(attacker);
                }

            if (_attackers.Count > 0) _commands.Issue(new AttackCommand(_attackers, target));
        }

        private void ApplyStop(NetCommand cmd)
        {
            if (cmd.Selection == null) return;
            for (int i = 0; i < cmd.Selection.Length; i++)
            {
                ISelectable s = OwnedSelectable(cmd.Selection[i], cmd.OwnerPlayer);
                if (s == null) continue;
                if (s is IMovableSelectable m) m.Movement?.Stop();
                if (s.Transform.TryGetComponent(out AttackComponent attacker)) attacker.StopAttacking();
            }
        }

        /// <summary>Resolves a unit id and verifies the issuing player owns it (host validation).</summary>
        private ISelectable OwnedSelectable(int unitId, int ownerPlayer)
        {
            ISelectable s = _registry.FindById(unitId);
            return s != null && s.OwnerId == ownerPlayer ? s : null;
        }
    }
}
