using Riftborne.Core.DI;
using Riftborne.Net;

namespace Riftborne.App
{
    /// <summary>
    /// Phase 6 bindings: the (loopback) transport, command router/relay, match session, and the
    /// network service. Swap LoopbackTransport for a FusionTransport once the Photon Fusion SDK is
    /// imported — nothing else changes.
    /// </summary>
    public sealed class NetInstaller : IInstaller
    {
        public void InstallBindings(IServiceContainer c)
        {
            c.RegisterSingleton<INetworkTransport, LoopbackTransport>();
            c.RegisterSingleton<MatchSession>();
            c.RegisterSingleton<NetworkCommandRouter>(); // ctor(UnitRegistry, CommandService)
            c.RegisterSingleton<NetworkCommandRelay>();   // ctor(INetworkTransport)
            c.RegisterSingleton<NetworkService>();         // ctor(INetworkTransport, NetworkCommandRouter, MatchSession)
        }
    }
}
