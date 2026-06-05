using Riftborne.AI.Data;
using Riftborne.Core.Common;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Buildings;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.AI.Brain
{
    /// <summary>
    /// Drop one of these in the scene to stand up an AI opponent: registers the player in the
    /// ledger (with its difficulty gather handicap), places its town hall, seeds starting
    /// workers, and registers a brain with the <see cref="AiService"/>.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AiBootstrapper : MonoBehaviour, IInjectable
    {
        [SerializeField] private int ownerId = PlayerConstants.EnemyBaseId;
        [SerializeField] private AiProfile profile;
        [Tooltip("AI base position. Zero = use this object's transform position.")]
        [SerializeField] private Vector3 basePosition = Vector3.zero;
        [SerializeField] private int startingWorkers = 3;

        public void Inject(IServiceContainer container)
        {
            if (profile == null)
            {
                Debug.LogError("[AiBootstrapper] No AiProfile assigned; skipping AI setup.");
                return;
            }

            var aiService = container.Resolve<AiService>();
            var ledger = container.Resolve<IResourceLedger>();
            var buildingFactory = container.Resolve<BuildingFactory>();
            var unitFactory = container.Resolve<UnitFactory>();

            Vector3 basePos = basePosition == Vector3.zero ? transform.position : basePosition;

            ledger.RegisterPlayer(ownerId, profile.startingGold, profile.startingWood, profile.startingFoodCap);
            ledger.SetGatherMultiplier(ownerId,
                profile.difficulty != null ? profile.difficulty.resourceMultiplier : 1f);

            if (profile.townHall != null)
                buildingFactory.Place(profile.townHall, ownerId, basePos, Quaternion.identity, instant: true);

            if (profile.workerUnit != null)
            {
                for (int i = 0; i < startingWorkers; i++)
                {
                    float angle = i * 1.5f;
                    Vector3 spot = basePos + new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle)) * 3f;
                    unitFactory.Spawn(profile.workerUnit, ownerId, spot, Quaternion.identity);
                }
            }

            aiService.RegisterAi(ownerId, profile, basePos);
        }
    }
}
