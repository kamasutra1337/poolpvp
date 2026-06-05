using System;
using System.Collections.Generic;

namespace Riftborne.Campaign.Runtime
{
    /// <summary>Per-mission record. Plain serializable (JsonUtility-friendly — no Dictionary).</summary>
    [Serializable]
    public sealed class MissionRecord
    {
        public string missionId;
        public bool completed;
        public int stars;
        public float bestTimeSeconds;
    }

    /// <summary>Persistent campaign meta-progress.</summary>
    [Serializable]
    public sealed class CampaignProgress
    {
        public string campaignId;
        public int highestUnlockedIndex;
        public List<MissionRecord> missions = new();
    }
}
