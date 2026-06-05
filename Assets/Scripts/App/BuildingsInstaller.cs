using Riftborne.Core.DI;
using Riftborne.Gameplay.Buildings;

namespace Riftborne.App
{
    /// <summary>
    /// Phase 2 building bindings. The placement controller and production components are
    /// scene MonoBehaviours injected by the bootstrap; only the factory is a pure service.
    /// </summary>
    public sealed class BuildingsInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            c.RegisterSingleton<BuildingFactory>(); // ctor(IObjectPool, IResourceLedger, DropOffRegistry, UnitRegistry, IEventBus)
        }
    }
}
