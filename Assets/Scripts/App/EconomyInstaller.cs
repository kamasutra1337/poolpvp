using Riftborne.Core.DI;
using Riftborne.Core.Economy;

namespace Riftborne.App
{
    /// <summary>Phase 2 economy bindings: the resource ledger and drop-off registry.</summary>
    public sealed class EconomyInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            c.RegisterSingleton<IResourceLedger, ResourceLedger>(); // ctor(IEventBus)
            c.RegisterSingleton<DropOffRegistry>();
        }
    }
}
