using Riftborne.Core.DI;
using Riftborne.Units.Combat;
using Riftborne.Units.Heroes;

namespace Riftborne.App
{
    /// <summary>
    /// Phase 3 bindings: experience and combat-death services. Both subscribe to the event
    /// bus in Initialize(), so the bootstrap resolves them into its initializable list.
    /// </summary>
    public sealed class HeroesInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            c.RegisterSingleton<ExperienceSystem>();   // ctor(IEventBus, UnitRegistry)
            c.RegisterSingleton<CombatDeathService>();  // ctor(IEventBus, UnitRegistry, UnitFactory)
        }
    }
}
