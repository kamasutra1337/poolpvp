using Riftborne.AI.Brain;
using Riftborne.Core.DI;

namespace Riftborne.App
{
    /// <summary>Phase 4 binding: the AI service (ITickable) that owns and ticks all AI brains.</summary>
    public sealed class AiInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            c.RegisterSingleton<AiService>(); // ctor(CommandService, IResourceLedger, UnitRegistry, BuildingFactory)
        }
    }
}
