using System.Collections.Generic;
using Riftborne.Core.Common;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Units;
using Riftborne.Gameplay.Commands;
using Riftborne.Gameplay.Input;
using Riftborne.Gameplay.Selection;
using Riftborne.Units.Combat;
using Riftborne.Units.Economy;
using UnityEngine;

namespace Riftborne.Gameplay.World
{
    /// <summary>
    /// Bridges gestures to game actions:
    ///   - tap a resource node (workers selected) -&gt; harvest order
    ///   - tap own/any selectable                 -&gt; select it
    ///   - tap ground (units selected)            -&gt; move order
    ///   - tap empty ground                       -&gt; clear selection
    ///   - drag box                               -&gt; multi-select own units (box-selectable only)
    /// Stands down while a building is being placed (<see cref="InteractionModeService"/>).
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class WorldInteractionController : MonoBehaviour, IInjectable
    {
        private GestureService _gestures;
        private SelectionService _selection;
        private CommandService _commands;
        private WorldRaycaster _raycaster;
        private UnitRegistry _units;
        private InteractionModeService _mode;
        private UnityEngine.Camera _camera;

        private readonly List<IUnitMovement> _moverBuffer = new();
        private readonly List<Harvester> _harvesterBuffer = new();
        private readonly List<AttackComponent> _attackerBuffer = new();
        private readonly List<ISelectable> _hitBuffer = new();

        public void Inject(IServiceContainer container)
        {
            _gestures = container.Resolve<GestureService>();
            _selection = container.Resolve<SelectionService>();
            _commands = container.Resolve<CommandService>();
            _raycaster = container.Resolve<WorldRaycaster>();
            _units = container.Resolve<UnitRegistry>();
            _mode = container.Resolve<InteractionModeService>();
            _camera = container.Resolve<UnityEngine.Camera>();

            _gestures.Tapped += OnTapped;
            _gestures.DragEnded += OnDragEnded;
        }

        private void OnDestroy()
        {
            if (_gestures == null) return;
            _gestures.Tapped -= OnTapped;
            _gestures.DragEnded -= OnDragEnded;
        }

        private void OnTapped(Vector2 screenPos)
        {
            if (_mode.Mode != InteractionMode.Normal) return;

            if (_raycaster.RaycastSelectable(screenPos, out Collider col))
            {
                // Resource node + workers selected -> harvest, otherwise select.
                ResourceNode node = col.GetComponentInParent<ResourceNode>();
                if (node != null && CollectSelectedHarvesters() > 0)
                {
                    _commands.Issue(new HarvestCommand(_harvesterBuffer, node));
                    return;
                }

                // Enemy target + combat units selected -> attack order.
                IDamageable damageable = col.GetComponentInParent<IDamageable>();
                if (damageable != null && damageable.OwnerId != PlayerConstants.LocalPlayerId
                    && CollectSelectedAttackers() > 0)
                {
                    _commands.Issue(new AttackCommand(_attackerBuffer, damageable));
                    return;
                }

                ISelectable selectable = col.GetComponentInParent<ISelectable>();
                if (selectable != null)
                {
                    _selection.Select(selectable);
                    return;
                }
            }

            if (_raycaster.RaycastGround(screenPos, out Vector3 point))
            {
                if (_selection.Selected.Count > 0) IssueMove(point);
                else _selection.Clear();
            }
        }

        private int CollectSelectedHarvesters()
        {
            _harvesterBuffer.Clear();
            var selected = _selection.Selected;
            for (int i = 0; i < selected.Count; i++)
            {
                if (selected[i].OwnerId != PlayerConstants.LocalPlayerId) continue;
                if (selected[i].Transform.TryGetComponent(out Harvester harvester))
                    _harvesterBuffer.Add(harvester);
            }
            return _harvesterBuffer.Count;
        }

        private int CollectSelectedAttackers()
        {
            _attackerBuffer.Clear();
            var selected = _selection.Selected;
            for (int i = 0; i < selected.Count; i++)
            {
                if (selected[i].OwnerId != PlayerConstants.LocalPlayerId) continue;
                if (selected[i].Transform.TryGetComponent(out AttackComponent attacker))
                    _attackerBuffer.Add(attacker);
            }
            return _attackerBuffer.Count;
        }

        private void IssueMove(Vector3 destination)
        {
            _moverBuffer.Clear();
            var selected = _selection.Selected;
            for (int i = 0; i < selected.Count; i++)
            {
                if (selected[i].OwnerId != PlayerConstants.LocalPlayerId) continue;

                // An explicit move is player intent — cancel any standing attack order so the
                // AttackComponent stops overriding the move destination next frame.
                if (selected[i].Transform.TryGetComponent(out AttackComponent attacker))
                    attacker.StopAttacking();

                if (selected[i] is IMovableSelectable movable && movable.Movement != null)
                    _moverBuffer.Add(movable.Movement);
            }

            if (_moverBuffer.Count > 0)
                _commands.Issue(new MoveCommand(_moverBuffer, destination));
        }

        private void OnDragEnded(Rect screenRect)
        {
            _hitBuffer.Clear();
            var all = _units.All;
            for (int i = 0; i < all.Count; i++)
            {
                ISelectable s = all[i];
                if (s.OwnerId != PlayerConstants.LocalPlayerId) continue;
                if (s is not IBoxSelectable) continue; // buildings are tap-only

                Vector3 sp = _camera.WorldToScreenPoint(s.Transform.position);
                if (sp.z > 0f && screenRect.Contains(new Vector2(sp.x, sp.y)))
                    _hitBuffer.Add(s);
            }

            if (_hitBuffer.Count > 0) _selection.SelectRange(_hitBuffer);
            else _selection.Clear();
        }
    }
}
