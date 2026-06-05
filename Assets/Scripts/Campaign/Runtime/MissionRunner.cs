using System.Collections.Generic;
using Riftborne.Campaign.Data;
using Riftborne.Core.Combat;
using Riftborne.Core.Common;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Core.Events;
using Riftborne.Core.Units;
using Riftborne.Units;
using UnityEngine;

namespace Riftborne.Campaign.Runtime
{
    /// <summary>
    /// Drives one mission: applies start state, evaluates objectives + lose conditions at a low
    /// cadence (not per frame), fires the scripted trigger graph (waves, dialogue, grants,
    /// forced win/lose), and resolves victory/defeat — persisting progress on a win.
    /// Place one in the mission scene with a <see cref="MissionDefinition"/> assigned.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class MissionRunner : MonoBehaviour, IInjectable
    {
        private const float EvalInterval = 0.25f;
        private const int PlayerOwner = PlayerConstants.LocalPlayerId;

        [SerializeField] private MissionDefinition mission;

        private UnitRegistry _registry;
        private IResourceLedger _ledger;
        private IEventBus _eventBus;
        private UnitFactory _unitFactory;
        private CampaignProgressService _progress;

        private readonly List<ObjectiveRuntime> _objectives = new();
        private bool[] _triggerFired;
        private float _elapsed;
        private float _evalAccumulator;
        private bool _started;
        private bool _ended;
        private bool _heroDied;
        private bool _playerHadAssets;

        public void Inject(IServiceContainer container)
        {
            _registry = container.Resolve<UnitRegistry>();
            _ledger = container.Resolve<IResourceLedger>();
            _eventBus = container.Resolve<IEventBus>();
            _unitFactory = container.Resolve<UnitFactory>();
            _progress = container.Resolve<CampaignProgressService>();
        }

        // Start the mission AFTER the bootstrap's full injection pass, so the HUD/DialoguePresenter
        // (which subscribe during their own Inject) are wired before the start events fire.
        private void Start()
        {
            if (_started || mission == null) return;
            if (_registry == null)
            {
                Debug.LogError(
                    "[MissionRunner] Inject() was never called — the runner must exist during GameBootstrap.Awake, " +
                    "or be injected manually via GameBootstrap.Container for additive/post-bootstrap scene loads.", this);
                return;
            }
            _started = true;
            StartMission();
        }

        private void OnDestroy()
        {
            // Symmetric with the subscribe in StartMission (only added once _started).
            if (_started && _eventBus != null) _eventBus.Unsubscribe<UnitDiedEvent>(OnUnitDied);
        }

        private void StartMission()
        {
            _ended = false;
            _elapsed = 0f;
            _evalAccumulator = 0f;
            _heroDied = false;
            _playerHadAssets = false;

            _objectives.Clear();
            if (mission.objectives != null)
                for (int i = 0; i < mission.objectives.Length; i++)
                    _objectives.Add(new ObjectiveRuntime(mission.objectives[i]));

            _triggerFired = new bool[mission.triggers?.Length ?? 0];

            TopUpStartResources();
            _eventBus.Subscribe<UnitDiedEvent>(OnUnitDied);
            _eventBus.Publish(new MissionStartedEvent(mission.missionId, mission.title));

            // Broadcast initial (Active) states so the HUD lists every objective up front.
            for (int i = 0; i < _objectives.Count; i++)
                _eventBus.Publish(new ObjectiveStateChangedEvent(
                    i, _objectives[i].State, _objectives[i].Definition.label, _objectives[i].IsOptional));

            FireConditionTriggers(TriggerCondition.OnStart);
        }

        private void Update()
        {
            if (_ended || mission == null) return;

            _elapsed += Time.deltaTime;
            _evalAccumulator += Time.deltaTime;
            if (_evalAccumulator < EvalInterval) return;
            _evalAccumulator = 0f;

            EvaluateObjectives();
            FireConditionTriggers(TriggerCondition.OnTimer);
            FireConditionTriggers(TriggerCondition.OnObjectiveComplete);

            if (CheckLose()) return;
            CheckWin();
        }

        private void EvaluateObjectives()
        {
            for (int i = 0; i < _objectives.Count; i++)
            {
                ObjectiveRuntime obj = _objectives[i];
                if (obj.Evaluate(_registry, _ledger, _elapsed, PlayerOwner))
                    _eventBus.Publish(new ObjectiveStateChangedEvent(i, obj.State, obj.Definition.label, obj.IsOptional));
            }
        }

        private void FireConditionTriggers(TriggerCondition condition)
        {
            if (mission.triggers == null) return;
            for (int i = 0; i < mission.triggers.Length; i++)
            {
                if (_triggerFired[i]) continue;
                TriggerDefinition t = mission.triggers[i];
                if (t.condition != condition || !ConditionMet(t)) continue;

                _triggerFired[i] = true;
                FireAction(t);
            }
        }

        private bool ConditionMet(in TriggerDefinition t) => t.condition switch
        {
            TriggerCondition.OnStart => true,
            TriggerCondition.OnTimer => _elapsed >= t.timeSeconds,
            TriggerCondition.OnObjectiveComplete =>
                t.objectiveIndex >= 0 && t.objectiveIndex < _objectives.Count
                && _objectives[t.objectiveIndex].State == ObjectiveState.Completed,
            _ => false
        };

        private void FireAction(in TriggerDefinition t)
        {
            switch (t.action)
            {
                case TriggerActionKind.SpawnWave:
                    SpawnWave(t);
                    break;
                case TriggerActionKind.ShowDialogue:
                    if (t.dialogue != null) _eventBus.Publish(new DialogueRequestedEvent(t.dialogue));
                    break;
                case TriggerActionKind.GrantResources:
                    _ledger.Add(PlayerOwner, ResourceType.Gold, t.grantGold);
                    _ledger.Add(PlayerOwner, ResourceType.Wood, t.grantWood);
                    break;
                case TriggerActionKind.EndMissionVictory:
                    EndMission(true);
                    break;
                case TriggerActionKind.EndMissionDefeat:
                    EndMission(false);
                    break;
            }
        }

        private void SpawnWave(in TriggerDefinition t)
        {
            if (t.spawnUnit == null || t.spawnCount <= 0) return;
            for (int i = 0; i < t.spawnCount; i++)
            {
                float angle = i * 1.4f;
                Vector3 offset = new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle)) * (1.5f + i * 0.3f);
                _unitFactory.Spawn(t.spawnUnit, t.spawnOwnerId, t.spawnPosition + offset, Quaternion.identity);
            }
        }

        private bool CheckLose()
        {
            // A failed required objective makes the mission unwinnable — resolve it as a defeat.
            for (int i = 0; i < _objectives.Count; i++)
                if (!_objectives[i].IsOptional && _objectives[i].State == ObjectiveState.Failed)
                {
                    EndMission(false);
                    return true;
                }

            if (mission.loseConditions == null) return false;

            int playerAssets = CountPlayerAssets();
            if (playerAssets > 0) _playerHadAssets = true;

            for (int i = 0; i < mission.loseConditions.Length; i++)
            {
                LoseCondition c = mission.loseConditions[i];
                bool lost = c.kind switch
                {
                    LoseConditionKind.PlayerEliminated => _playerHadAssets && playerAssets == 0,
                    LoseConditionKind.HeroDied => _heroDied,
                    LoseConditionKind.TimeLimit => c.timeLimitSeconds > 0f && _elapsed >= c.timeLimitSeconds,
                    _ => false
                };
                if (lost)
                {
                    EndMission(false);
                    return true;
                }
            }
            return false;
        }

        private void CheckWin()
        {
            int required = 0;
            for (int i = 0; i < _objectives.Count; i++)
            {
                if (_objectives[i].IsOptional) continue;
                required++;
                if (_objectives[i].State != ObjectiveState.Completed) return; // a required objective is outstanding
            }
            if (required > 0) EndMission(true);
        }

        private void EndMission(bool won)
        {
            if (_ended) return;
            _ended = true;

            int stars = won ? ComputeStars() : 0;
            _eventBus.Publish(new MissionEndedEvent(mission.missionId, won, _elapsed, stars));
            if (won) _progress.MarkComplete(mission.missionId, stars, _elapsed);
        }

        private int ComputeStars()
        {
            int stars = 1;
            if (mission.parTimeSeconds > 0 && _elapsed <= mission.parTimeSeconds) stars++;
            if (AllBonusComplete()) stars++;
            return Mathf.Min(3, stars);
        }

        private bool AllBonusComplete()
        {
            bool anyBonus = false;
            for (int i = 0; i < _objectives.Count; i++)
            {
                if (!_objectives[i].IsOptional) continue;
                anyBonus = true;
                if (_objectives[i].State != ObjectiveState.Completed) return false;
            }
            return anyBonus;
        }

        private int CountPlayerAssets()
        {
            int count = 0;
            var all = _registry.All;
            for (int i = 0; i < all.Count; i++)
                if (all[i].OwnerId == PlayerOwner) count++;
            return count;
        }

        private void TopUpStartResources()
        {
            if (!_ledger.IsRegistered(PlayerOwner)) return;
            ResourceSnapshot r = _ledger.Get(PlayerOwner);
            if (mission.startGold > r.Gold) _ledger.Add(PlayerOwner, ResourceType.Gold, mission.startGold - r.Gold);
            if (mission.startWood > r.Wood) _ledger.Add(PlayerOwner, ResourceType.Wood, mission.startWood - r.Wood);
        }

        private void OnUnitDied(UnitDiedEvent e)
        {
            if (e.IsHero && e.OwnerId == PlayerOwner) _heroDied = true;
        }
    }
}
