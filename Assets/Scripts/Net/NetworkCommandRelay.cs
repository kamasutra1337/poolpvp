using UnityEngine;

namespace Riftborne.Net
{
    /// <summary>
    /// Issuer-side seam: gameplay calls these instead of executing a command locally. Each call
    /// builds an ID-referenced <see cref="NetCommand"/> and sends it via the transport toward the
    /// host. (Wiring WorldInteractionController through this — when a match is active — is the
    /// integration step; single-player keeps executing commands directly.)
    /// </summary>
    public sealed class NetworkCommandRelay
    {
        private readonly INetworkTransport _transport;
        private int _sequence;

        public NetworkCommandRelay(INetworkTransport transport) => _transport = transport;

        public void IssueMove(int ownerPlayer, int[] unitIds, Vector3 destination)
            => _transport.Send(NetCommand.Move(ownerPlayer, unitIds, destination, _sequence++));

        public void IssueAttack(int ownerPlayer, int[] unitIds, int targetUnitId)
            => _transport.Send(NetCommand.Attack(ownerPlayer, unitIds, targetUnitId, _sequence++));

        public void IssueStop(int ownerPlayer, int[] unitIds)
            => _transport.Send(NetCommand.StopOrder(ownerPlayer, unitIds, _sequence++));
    }
}
