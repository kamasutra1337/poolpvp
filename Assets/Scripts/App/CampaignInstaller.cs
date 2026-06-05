using Riftborne.Campaign.Runtime;
using Riftborne.Core.DI;
using Riftborne.Core.Save;

namespace Riftborne.App
{
    /// <summary>Phase 5 bindings: the save store and campaign progress service.</summary>
    public sealed class CampaignInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            c.RegisterSingleton<ISaveStore, JsonSaveStore>();
            c.RegisterSingleton<CampaignProgressService>(); // ctor(ISaveStore); IInitializable (loads on bootstrap)
        }
    }
}
