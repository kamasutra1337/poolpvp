using System.Collections.Generic;
using Riftborne.AI.Brain;
using Riftborne.Core.Contracts;
using Riftborne.Gameplay.Commands;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.AI.Military
{
    /// <summary>
    /// Builds an army at the production building and runs a simple squad loop: gather until the
    /// attack threshold, push the nearest enemy, fall back when the army is whittled down. A
    /// lightweight stand-in for the full influence-map wave planner (a documented refinement).
    /// </summary>
    public sealed class AiMilitaryManager
    {
        private enum SquadState { Gathering, Attacking, Retreating }

        private readonly List<IUnitMovement> _movers = new();
        private SquadState _state = SquadState.Gathering;
        private int _trainToggle;

        public void Evaluate(AiWorldSnapshot snapshot, AiContext context)
        {
            TrainArmy(snapshot, context);
            UpdateSquad(snapshot, context);
        }

        private void TrainArmy(AiWorldSnapshot snapshot, AiContext context)
        {
            var armyUnits = context.Profile.armyUnits;
            if (armyUnits == null || armyUnits.Length == 0) return;

            // Rotate through the roster and queue the first affordable unit this tick, so a costly
            // lead unit can't permanently block training a cheaper one. Always advance the cursor.
            for (int k = 0; k < armyUnits.Length; k++)
            {
                UnitDefinition unit = armyUnits[(_trainToggle + k) % armyUnits.Length];
                if (unit == null) continue;

                for (int i = 0; i < snapshot.Production.Count; i++)
                {
                    if (snapshot.Production[i].CanProduce(unit))
                    {
                        context.Commands.Issue(new TrainUnitCommand(snapshot.Production[i], unit));
                        _trainToggle = (_trainToggle + 1) % armyUnits.Length;
                        return; // one per tick
                    }
                }
            }
            _trainToggle = (_trainToggle + 1) % armyUnits.Length;
        }

        private void UpdateSquad(AiWorldSnapshot snapshot, AiContext context)
        {
            int n = snapshot.Army.Count;
            var profile = context.Profile;

            switch (_state)
            {
                case SquadState.Gathering:
                    if (n >= profile.armyAttackThreshold && snapshot.HasEnemy)
                        _state = SquadState.Attacking;
                    break;

                case SquadState.Attacking:
                    if (n <= profile.armyRetreatThreshold) { _state = SquadState.Retreating; break; }
                    if (!snapshot.HasEnemy) { _state = SquadState.Gathering; break; }

                    IDamageable target = NearestEnemyToArmy(snapshot);
                    if (target != null) context.Commands.Issue(new AttackCommand(snapshot.Army, target));
                    else March(snapshot, context, snapshot.EnemyTarget);
                    break;

                case SquadState.Retreating:
                    RetreatToBase(snapshot, context);
                    if (n >= profile.armyAttackThreshold) _state = SquadState.Gathering;
                    break;
            }
        }

        private static IDamageable NearestEnemyToArmy(AiWorldSnapshot snapshot)
        {
            if (snapshot.Army.Count == 0 || snapshot.Enemies.Count == 0) return null;

            Vector3 centroid = Vector3.zero;
            for (int i = 0; i < snapshot.Army.Count; i++)
                centroid += snapshot.Army[i].transform.position;
            centroid /= snapshot.Army.Count;

            IDamageable best = null;
            float bestSqr = float.MaxValue;
            for (int i = 0; i < snapshot.Enemies.Count; i++)
            {
                IDamageable e = snapshot.Enemies[i];
                if (!e.IsAlive) continue;
                float sqr = (e.Transform.position - centroid).sqrMagnitude;
                if (sqr < bestSqr) { bestSqr = sqr; best = e; }
            }
            return best;
        }

        private void March(AiWorldSnapshot snapshot, AiContext context, Vector3 destination)
        {
            CollectMovers(snapshot);
            if (_movers.Count > 0) context.Commands.Issue(new MoveCommand(_movers, destination));
        }

        private void RetreatToBase(AiWorldSnapshot snapshot, AiContext context)
        {
            for (int i = 0; i < snapshot.Army.Count; i++)
                snapshot.Army[i].StopAttacking();

            CollectMovers(snapshot);
            if (_movers.Count > 0) context.Commands.Issue(new MoveCommand(_movers, context.BasePosition));
        }

        private void CollectMovers(AiWorldSnapshot snapshot)
        {
            _movers.Clear();
            for (int i = 0; i < snapshot.Army.Count; i++)
                if (snapshot.Army[i].TryGetComponent(out IUnitMovement mover))
                    _movers.Add(mover);
        }
    }
}
