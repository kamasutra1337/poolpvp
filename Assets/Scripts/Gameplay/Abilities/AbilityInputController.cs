using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Gameplay.Commands;
using Riftborne.Gameplay.Input;
using Riftborne.Gameplay.World;
using Riftborne.Units.Abilities;
using UnityEngine;

namespace Riftborne.Gameplay.Abilities
{
    /// <summary>
    /// Mobile two-step cast flow: tap an ability button (<see cref="BeginCast"/>), then tap the
    /// target/point to fire. Self/no-target abilities fire immediately. While targeting, the
    /// world interaction controller stands down via <see cref="InteractionModeService"/>.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AbilityInputController : MonoBehaviour, IInjectable
    {
        private GestureService _gestures;
        private WorldRaycaster _raycaster;
        private InteractionModeService _mode;
        private CommandService _commands;

        private AbilityBook _pendingBook;
        private int _pendingIndex = -1;
        private TargetingMode _pendingTargeting;
        private bool _casting;
        private bool _resetModeQueued;

        public bool IsCasting => _casting;

        public void Inject(IServiceContainer container)
        {
            _gestures = container.Resolve<GestureService>();
            _raycaster = container.Resolve<WorldRaycaster>();
            _mode = container.Resolve<InteractionModeService>();
            _commands = container.Resolve<CommandService>();

            _gestures.Tapped += OnTapped;
        }

        private void OnDestroy()
        {
            if (_gestures != null) _gestures.Tapped -= OnTapped;
        }

        /// <summary>Begins casting ability <paramref name="index"/> for the given hero's book.</summary>
        public void BeginCast(AbilityBook book, int index)
        {
            CancelCast();
            if (book == null || index < 0 || index >= book.Abilities.Count) return;

            AbilityDefinition def = book.Abilities[index].Definition;

            if (def.targeting == TargetingMode.None || def.targeting == TargetingMode.Self)
            {
                _commands.Issue(new CastAbilityCommand(book, index, null, book.transform.position));
                return;
            }

            _pendingBook = book;
            _pendingIndex = index;
            _pendingTargeting = def.targeting;
            _casting = true;
            _mode.Set(InteractionMode.CastingAbility);
        }

        public void CancelCast()
        {
            _pendingBook = null;
            _pendingIndex = -1;
            _casting = false;
            _mode?.Set(InteractionMode.Normal);
        }

        private void Update()
        {
            if (_resetModeQueued)
            {
                _resetModeQueued = false;
                _mode.Set(InteractionMode.Normal);
            }
        }

        private void OnTapped(Vector2 screenPos)
        {
            if (!_casting || _pendingBook == null) return;

            IDamageable target = null;
            Vector3 point;

            if (_pendingTargeting == TargetingMode.Unit)
            {
                if (_raycaster.RaycastSelectable(screenPos, out Collider col))
                    target = col.GetComponentInParent<IDamageable>();
                point = target != null ? target.Transform.position : _pendingBook.transform.position;
            }
            else // Point
            {
                if (!_raycaster.RaycastGround(screenPos, out point))
                    return; // need a valid ground point; stay in casting mode
            }

            _commands.Issue(new CastAbilityCommand(_pendingBook, _pendingIndex, target, point));

            _pendingBook = null;
            _pendingIndex = -1;
            _casting = false;
            _resetModeQueued = true; // keep CastingAbility this frame, reset next
        }
    }
}
