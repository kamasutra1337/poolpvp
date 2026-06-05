using UnityEngine;

namespace Riftborne.Campaign.Data
{
    /// <summary>
    /// An ordered list of missions. Completing mission N unlocks N+1. Create via
    /// Assets &gt; Create &gt; Riftborne/Campaign &gt; Campaign.
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Campaign/Campaign", fileName = "CampaignDefinition")]
    public sealed class CampaignDefinition : ScriptableObject
    {
        public string campaignId = "valebright_intro";
        public string displayName = "Embers of the Watchfire";
        public MissionDefinition[] missions;
    }
}
