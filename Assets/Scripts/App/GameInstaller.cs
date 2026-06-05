using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Events;
using Riftborne.Core.Units;
using Riftborne.Gameplay.Commands;
using Riftborne.Gameplay.Input;
using Riftborne.Gameplay.Selection;
using Riftborne.Gameplay.World;
using Riftborne.Units;

namespace Riftborne.App
{
    /// <summary>
    /// Registers all Phase 1 services. Camera and IObjectPool are pre-registered by the
    /// bootstrap (they need scene/runtime instances) before this runs.
    /// Later phases add EconomyInstaller, AiInstaller, NetworkInstaller, etc.
    /// </summary>
    public sealed class GameInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            // Core services
            c.RegisterSingleton<IEventBus, EventBus>();
            c.RegisterSingleton<IInputService, TouchInputService>();
            c.RegisterSingleton<UnitRegistry>();

            // Gameplay services (constructor-injected from the above)
            c.RegisterSingleton<GestureService>();   // ITickable, ctor(IInputService)
            c.RegisterSingleton<SelectionService>();  // ctor(IEventBus)
            c.RegisterSingleton<CommandService>();
            c.RegisterSingleton<WorldRaycaster>();    // ctor(Camera) — Camera registered in bootstrap
            c.RegisterSingleton<InteractionModeService>(); // arbitrates tap between selection & placement

            // Units
            c.RegisterSingleton<UnitFactory>();       // ctor(IObjectPool, UnitRegistry, IServiceContainer, IResourceLedger)
        }
    }
}
