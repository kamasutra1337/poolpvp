using System;

namespace Riftborne.Net
{
    /// <summary>
    /// Abstraction over the actual networking backend. <see cref="LoopbackTransport"/> implements
    /// it in-process for testing; a Fusion adapter (FusionTransport) implements it over a
    /// NetworkRunner once the Photon Fusion SDK is imported — gameplay code never changes.
    /// </summary>
    public interface INetworkTransport
    {
        NetworkRole Role { get; }
        bool IsHost { get; }

        void StartHost();
        void StartClient();
        void Shutdown();

        /// <summary>Issuer side: send an order toward the host authority.</summary>
        void Send(NetCommand command);

        /// <summary>Host side: an order arrived to be validated + applied.</summary>
        event Action<NetCommand> CommandReceived;
    }
}
