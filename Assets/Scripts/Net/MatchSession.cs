using System.Collections.Generic;

namespace Riftborne.Net
{
    public enum MatchPhase { Offline, Lobby, Loading, Playing, Ended }

    /// <summary>
    /// Lobby/match lifecycle state (design §7). Host-authoritative in a real session; here it's a
    /// plain state holder the lobby/match UI reads. Resources stay in the ResourceLedger
    /// (per-player), not here.
    /// </summary>
    public sealed class MatchSession
    {
        private readonly List<int> _players = new();
        private readonly HashSet<int> _ready = new();

        public MatchPhase Phase { get; private set; } = MatchPhase.Offline;
        public int WinnerTeam { get; private set; } = -1;
        public IReadOnlyList<int> Players => _players;

        public void EnterLobby()
        {
            Phase = MatchPhase.Lobby;
            _players.Clear();
            _ready.Clear();
            WinnerTeam = -1;
        }

        public void AddPlayer(int playerId)
        {
            if (!_players.Contains(playerId)) _players.Add(playerId);
        }

        public void SetReady(int playerId, bool ready)
        {
            if (ready) _ready.Add(playerId);
            else _ready.Remove(playerId);
        }

        public bool AllReady(int requiredPlayers) =>
            _players.Count >= requiredPlayers && _ready.Count >= requiredPlayers;

        public void StartMatch() => Phase = MatchPhase.Playing;

        public void EndMatch(int winnerTeam)
        {
            WinnerTeam = winnerTeam;
            Phase = MatchPhase.Ended;
        }
    }
}
