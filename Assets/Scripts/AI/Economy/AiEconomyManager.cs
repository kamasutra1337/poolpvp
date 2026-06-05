using System.Collections.Generic;
using Riftborne.AI.Brain;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Buildings;
using Riftborne.Gameplay.Commands;
using Riftborne.Units;
using Riftborne.Units.Economy;
using UnityEngine;

namespace Riftborne.AI.Economy
{
    /// <summary>
    /// Keeps the AI economy running: idle workers harvest, the worker count climbs to target,
    /// a production building gets built, and supply stays ahead of the Food cap. All actions go
    /// through the same CommandService the player uses.
    /// </summary>
    public sealed class AiEconomyManager
    {
        private readonly List<Harvester> _single = new(1);
        private int _gatherToggle;

        public void Evaluate(AiWorldSnapshot snapshot, AiContext context)
        {
            AssignIdleWorkers(snapshot, context);
            TrainWorkers(snapshot, context);
            EnsureProductionBuilding(snapshot, context);
            EnsureSupply(snapshot, context);
        }

        private void AssignIdleWorkers(AiWorldSnapshot snapshot, AiContext context)
        {
            for (int i = 0; i < snapshot.IdleWorkers.Count; i++)
            {
                Harvester worker = snapshot.IdleWorkers[i];
                ResourceType preferred = (_gatherToggle++ & 1) == 0 ? ResourceType.Gold : ResourceType.Wood;
                ResourceNode node = FindNearestNode(context.Nodes, worker.transform.position, preferred);
                if (node == null) continue;

                _single.Clear();
                _single.Add(worker);
                context.Commands.Issue(new HarvestCommand(_single, node));
            }
        }

        private void TrainWorkers(AiWorldSnapshot snapshot, AiContext context)
        {
            UnitDefinition worker = context.Profile.workerUnit;
            if (worker == null) return;

            // Count queued workers too: a just-queued worker is not in the registry until it
            // spawns (buildTime later), so counting only spawned workers would re-queue every
            // tick and overshoot the target / drain the economy.
            int inTraining = 0;
            for (int i = 0; i < snapshot.Production.Count; i++)
                if (snapshot.Production[i].Produces(worker))
                    inTraining += snapshot.Production[i].Count;

            if (snapshot.Workers.Count + inTraining >= context.Profile.workerTarget) return;

            for (int i = 0; i < snapshot.Production.Count; i++)
            {
                if (snapshot.Production[i].CanProduce(worker))
                {
                    context.Commands.Issue(new TrainUnitCommand(snapshot.Production[i], worker));
                    return; // one per tick
                }
            }
        }

        private void EnsureProductionBuilding(AiWorldSnapshot snapshot, AiContext context)
        {
            var def = context.Profile.productionBuilding;
            if (def == null || HasBuilding(snapshot, def)) return;
            if (!context.Ledger.CanAfford(context.OwnerId, def.Cost)) return;

            Vector3 pos = BuildSlot(context, snapshot.Buildings.Count);
            context.Commands.Issue(new PlaceBuildingCommand(context.BuildingFactory, context.Ledger, def, context.OwnerId, pos));
        }

        private void EnsureSupply(AiWorldSnapshot snapshot, AiContext context)
        {
            var profile = context.Profile;
            var def = profile.supplyBuilding;
            if (def == null) return;
            if (profile.difficulty != null && !profile.difficulty.proactiveSupply) return;
            if (snapshot.Resources.FoodAvailable > profile.supplyBufferFood) return;
            if (HasUnderConstruction(snapshot, def)) return; // already building one
            if (!context.Ledger.CanAfford(context.OwnerId, def.Cost)) return;

            Vector3 pos = BuildSlot(context, snapshot.Buildings.Count + 1);
            context.Commands.Issue(new PlaceBuildingCommand(context.BuildingFactory, context.Ledger, def, context.OwnerId, pos));
        }

        private static bool HasBuilding(AiWorldSnapshot snapshot, BuildingDefinition def)
        {
            for (int i = 0; i < snapshot.Buildings.Count; i++)
                if (snapshot.Buildings[i].Definition == def)
                    return true;
            return false;
        }

        private static bool HasUnderConstruction(AiWorldSnapshot snapshot, BuildingDefinition def)
        {
            for (int i = 0; i < snapshot.Buildings.Count; i++)
                if (snapshot.Buildings[i].Definition == def
                    && snapshot.Buildings[i].State == BuildingState.UnderConstruction)
                    return true;
            return false;
        }

        private static ResourceNode FindNearestNode(ResourceNode[] nodes, Vector3 from, ResourceType preferred)
        {
            ResourceNode bestPreferred = null, bestAny = null;
            float prefSqr = float.MaxValue, anySqr = float.MaxValue;
            if (nodes == null) return null;

            for (int i = 0; i < nodes.Length; i++)
            {
                ResourceNode n = nodes[i];
                if (n == null || n.IsDepleted) continue;

                float sqr = (n.Position - from).sqrMagnitude;
                if (sqr < anySqr) { anySqr = sqr; bestAny = n; }
                if (n.ResourceType == preferred && sqr < prefSqr) { prefSqr = sqr; bestPreferred = n; }
            }
            return bestPreferred != null ? bestPreferred : bestAny;
        }

        private static Vector3 BuildSlot(AiContext context, int index)
        {
            float angle = index * 2.3999632f; // golden angle (rad) spreads slots around the base
            float radius = context.Profile.buildSpacing * (1f + index * 0.12f);
            return context.BasePosition + new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle)) * radius;
        }
    }
}
