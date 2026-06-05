using System.Collections.Generic;
using Riftborne.AI.Brain;
using Riftborne.Campaign.Runtime;
using Riftborne.Core.Common;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Core.Lifecycle;
using Riftborne.Core.Pooling;
using Riftborne.Gameplay.Input;
using Riftborne.Net;
using Riftborne.Units.Combat;
using Riftborne.Units.Economy;
using Riftborne.Units.Heroes;
using UnityEngine;

namespace Riftborne.App
{
    /// <summary>
    /// Composition root. Place ONE of these in the bootstrap scene.
    /// Order of operations in Awake:
    ///   1. build the container and register runtime instances (camera, pool);
    ///   2. run installers;
    ///   3. collect tickables;
    ///   4. inject every IInjectable MonoBehaviour in the scene.
    /// Runs first thanks to a very low execution order.
    /// </summary>
    [DefaultExecutionOrder(-10000)]
    [DisallowMultipleComponent]
    public sealed class GameBootstrap : MonoBehaviour
    {
        [Tooltip("Main world camera. Falls back to Camera.main if left empty.")]
        [SerializeField] private UnityEngine.Camera worldCamera;

        [Header("Starting economy (local player)")]
        [Tooltip("Optional. If set, overrides the fallback starting values below.")]
        [SerializeField] private FactionEconomyProfile startingProfile;
        [SerializeField] private int fallbackGold = 500;
        [SerializeField] private int fallbackWood = 200;
        [SerializeField] private int fallbackFoodCap = 10;

        [Header("Heroes")]
        [Tooltip("Optional XP curve override; defaults to the canon curve if empty.")]
        [SerializeField] private XpCurveDefinition xpCurve;

        private ServiceContainer _container;
        private readonly List<ITickable> _tickables = new();
        private readonly List<IInitializable> _initializables = new();

        public IServiceContainer Container => _container;

        private void Awake()
        {
            if (worldCamera == null) worldCamera = UnityEngine.Camera.main;
            if (worldCamera == null)
            {
                throw new System.InvalidOperationException(
                    "[GameBootstrap] No world camera assigned and Camera.main is null. " +
                    "Assign one in the inspector or tag a camera as MainCamera.");
            }

            _container = new ServiceContainer();
            _container.RegisterInstance<IServiceContainer>(_container);
            _container.RegisterInstance(worldCamera);

            var poolRoot = new GameObject("~PooledObjects").transform;
            poolRoot.SetParent(transform, false);
            _container.RegisterInstance<IObjectPool>(new GameObjectPool(poolRoot));

            var installers = new IInstaller[]
            {
                new GameInstaller(),
                new EconomyInstaller(),
                new BuildingsInstaller(),
                new HeroesInstaller(),
                new AiInstaller(),
                new CampaignInstaller(),
                new NetInstaller(),
            };
            for (int i = 0; i < installers.Length; i++)
                installers[i].InstallBindings(_container);

            RegisterStartingResources();
            CollectLifecycleServices();
            InjectSceneObjects();
            RunInitializables();
        }

        private void RegisterStartingResources()
        {
            var ledger = _container.Resolve<IResourceLedger>();
            int gold = startingProfile != null ? startingProfile.startingGold : fallbackGold;
            int wood = startingProfile != null ? startingProfile.startingWood : fallbackWood;
            int foodCap = startingProfile != null ? startingProfile.startingFoodCap : fallbackFoodCap;
            ledger.RegisterPlayer(PlayerConstants.LocalPlayerId, gold, wood, foodCap);
        }

        /// <summary>
        /// Resolve the services that take part in the central tick/init loops.
        /// Listed explicitly so update order is deterministic and obvious.
        /// </summary>
        private void CollectLifecycleServices()
        {
            AddService(_container.Resolve<GestureService>());

            var experience = _container.Resolve<ExperienceSystem>();
            if (xpCurve != null && xpCurve.xpToNextLevel != null && xpCurve.xpToNextLevel.Length > 0)
                experience.SetCurve(xpCurve.xpToNextLevel);
            AddService(experience);

            AddService(_container.Resolve<CombatDeathService>());
            AddService(_container.Resolve<AiService>());
            AddService(_container.Resolve<CampaignProgressService>());
            AddService(_container.Resolve<NetworkService>());
        }

        private void AddService(object service)
        {
            if (service is ITickable tickable && !_tickables.Contains(tickable))
                _tickables.Add(tickable);
            if (service is IInitializable init && !_initializables.Contains(init))
                _initializables.Add(init);
        }

        private void InjectSceneObjects()
        {
            var behaviours = FindObjectsByType<MonoBehaviour>(
                FindObjectsInactive.Include, FindObjectsSortMode.None);

            for (int i = 0; i < behaviours.Length; i++)
                if (behaviours[i] is IInjectable injectable)
                    injectable.Inject(_container);
        }

        private void RunInitializables()
        {
            for (int i = 0; i < _initializables.Count; i++)
                _initializables[i].Initialize();
        }

        private void Update()
        {
            float dt = Time.unscaledDeltaTime;
            for (int i = 0; i < _tickables.Count; i++)
                _tickables[i].Tick(dt);
        }
    }
}
