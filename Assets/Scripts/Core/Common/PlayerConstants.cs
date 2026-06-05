namespace Riftborne.Core.Common
{
    /// <summary>Owner-id conventions used across selection, AI, and (later) networking.</summary>
    public static class PlayerConstants
    {
        /// <summary>The local human player. Only these units are box-selectable.</summary>
        public const int LocalPlayerId = 0;

        /// <summary>Neutral / environment (critters, neutral camps).</summary>
        public const int NeutralId = -1;

        /// <summary>First enemy/AI slot. Additional players use 1, 2, 3...</summary>
        public const int EnemyBaseId = 1;
    }
}
