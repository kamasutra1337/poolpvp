using UnityEngine;

namespace Riftborne.Net
{
    public enum MatchMode { Quick, Ranked, Custom }
    public enum MatchSize { OneVsOne, TwoVsTwo }

    /// <summary>
    /// Networking tuning (design §2/§7). Create via Assets &gt; Create &gt; Riftborne/Net &gt; Network Config.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Net/Network Config", fileName = "NetworkConfig")]
    public sealed class NetworkConfig : ScriptableObject
    {
        [Tooltip("Simulation tick rate (Hz). 30 Hz halves bandwidth/battery vs 60 for an RTS.")]
        public int simulationTickRate = 30;
        [Tooltip("Command/input send rate (Hz). Matches sim.")]
        public int inputSendRate = 30;
        [Tooltip("Max client-side prediction ticks (~266 ms at 30 Hz).")]
        public int maxPredictionTicks = 8;

        public MatchMode mode = MatchMode.Quick;
        public MatchSize size = MatchSize.OneVsOne;

        public int PlayersPerMatch => size == MatchSize.OneVsOne ? 2 : 4;
    }
}
