using Riftborne.Core.Combat;
using Riftborne.Core.Events;
using Riftborne.Core.Lifecycle;
using Riftborne.Core.Units;

namespace Riftborne.Units.Combat
{
    /// <summary>
    /// Despawns dead units through the <see cref="UnitFactory"/> (which releases their Food and
    /// returns them to the pool). XP is granted separately by the ExperienceSystem on the same
    /// event. Hero revival is a later-phase feature; for now heroes despawn like any unit.
    /// </summary>
    public sealed class CombatDeathService : IInitializable
    {
        private readonly IEventBus _eventBus;
        private readonly UnitRegistry _registry;
        private readonly UnitFactory _factory;

        public CombatDeathService(IEventBus eventBus, UnitRegistry registry, UnitFactory factory)
        {
            _eventBus = eventBus;
            _registry = registry;
            _factory = factory;
        }

        public void Initialize() => _eventBus.Subscribe<UnitDiedEvent>(OnUnitDied);

        private void OnUnitDied(UnitDiedEvent e)
        {
            // `is Unit` intentionally excludes buildings (also ISelectable/IDamageable): they
            // self-manage teardown via Building.Demolish() rather than the unit factory/pool.
            if (_registry.FindById(e.UnitId) is Unit unit)
                _factory.Despawn(unit);
        }
    }
}
