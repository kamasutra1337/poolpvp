using System;

namespace Riftborne.Net
{
    /// <summary>
    /// In-process transport: a sent command is echoed straight back to the local
    /// <see cref="CommandReceived"/> handler. This lets the whole replication seam (relay →
    /// transport → router) run and be tested with no server. Swap for FusionTransport for real
    /// peers; the only difference is that Send goes over the wire to the host.
    /// </summary>
    public sealed class LoopbackTransport : INetworkTransport
    {
        public NetworkRole Role { get; private set; } = NetworkRole.Offline;
        public bool IsHost => Role != NetworkRole.Client;

        public event Action<NetCommand> CommandReceived;

        public void StartHost() => Role = NetworkRole.Host;
        // As a client, IsHost becomes false, so NetworkService does NOT apply commands on this peer —
        // the host applies and replicates (host authority). The default Offline role IS a host locally.
        public void StartClient() => Role = NetworkRole.Client;
        public void Shutdown() => Role = NetworkRole.Offline;

        public void Send(NetCommand command) => CommandReceived?.Invoke(command);
    }
}
