using Riftborne.Core.Lifecycle;

namespace Riftborne.Net
{
    /// <summary>
    /// Ties the transport, command router, and match session together. On Initialize it routes
    /// received commands to the host-side apply path (only the host actually applies — clients
    /// render replicated state). Exposes simple host/lobby helpers for testing the seam.
    /// </summary>
    public sealed class NetworkService : IInitializable
    {
        private readonly INetworkTransport _transport;
        private readonly NetworkCommandRouter _router;
        private readonly MatchSession _session;

        public NetworkService(INetworkTransport transport, NetworkCommandRouter router, MatchSession session)
        {
            _transport = transport;
            _router = router;
            _session = session;
        }

        public INetworkTransport Transport => _transport;
        public MatchSession Session => _session;

        public void Initialize() => _transport.CommandReceived += OnCommandReceived;

        /// <summary>Single-player/host helper: start a host session and a 1-player match.</summary>
        public void StartLocalHostMatch()
        {
            _transport.StartHost();
            _session.EnterLobby();
            _session.AddPlayer(0);
            _session.StartMatch();
        }

        // Host authority: only the host validates + applies. Clients send to the host and render the
        // replicated result; with the loopback transport the local peer is the host.
        private void OnCommandReceived(NetCommand command)
        {
            if (_transport.IsHost) _router.Apply(command);
        }
    }
}
