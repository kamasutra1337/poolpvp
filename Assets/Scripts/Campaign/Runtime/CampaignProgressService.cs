using Riftborne.Core.Lifecycle;
using Riftborne.Core.Save;
using UnityEngine;

namespace Riftborne.Campaign.Runtime
{
    /// <summary>
    /// Loads/saves campaign meta-progress through the <see cref="ISaveStore"/> so mission
    /// completion (and stars/best time) survives an app restart.
    /// </summary>
    public sealed class CampaignProgressService : IInitializable
    {
        private const string SaveKey = "riftborne.campaign.progress";

        private readonly ISaveStore _store;
        private CampaignProgress _progress;

        public CampaignProgressService(ISaveStore store) => _store = store;

        public int HighestUnlockedIndex => _progress?.highestUnlockedIndex ?? 0;

        public void Initialize()
        {
            if (!_store.TryLoad(SaveKey, out _progress) || _progress == null)
                _progress = new CampaignProgress();
        }

        public bool IsComplete(string missionId) => FindRecord(missionId)?.completed ?? false;

        public MissionRecord GetRecord(string missionId) => FindRecord(missionId);

        /// <summary>Records a mission win (keeps the best stars/time) and persists.</summary>
        public void MarkComplete(string missionId, int stars, float timeSeconds)
        {
            if (string.IsNullOrEmpty(missionId)) return;
            _progress ??= new CampaignProgress();

            MissionRecord record = FindRecord(missionId);
            if (record == null)
            {
                record = new MissionRecord { missionId = missionId, bestTimeSeconds = float.MaxValue };
                _progress.missions.Add(record);
            }

            record.completed = true;
            record.stars = Mathf.Max(record.stars, stars);
            record.bestTimeSeconds = Mathf.Min(record.bestTimeSeconds, timeSeconds);

            _store.Save(SaveKey, _progress);
        }

        /// <summary>Unlocks missions up to (and including) the given campaign index.</summary>
        public void UnlockUpTo(int index)
        {
            _progress ??= new CampaignProgress();
            if (index + 1 > _progress.highestUnlockedIndex)
            {
                _progress.highestUnlockedIndex = index + 1;
                _store.Save(SaveKey, _progress);
            }
        }

        private MissionRecord FindRecord(string missionId)
        {
            if (_progress?.missions == null) return null;
            for (int i = 0; i < _progress.missions.Count; i++)
                if (_progress.missions[i].missionId == missionId)
                    return _progress.missions[i];
            return null;
        }
    }
}
