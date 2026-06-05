using Riftborne.AI.Data;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Buildings;
using Riftborne.Gameplay.Commands;
using Riftborne.Units.Economy;
using UnityEngine;

namespace Riftborne.AI.Brain
{
    /// <summary>Per-brain shared dependencies handed to the manager layers.</summary>
    public sealed class AiContext
    {
        public int OwnerId;
        public AiProfile Profile;
        public Vector3 BasePosition;
        public CommandService Commands;
        public IResourceLedger Ledger;
        public BuildingFactory BuildingFactory;
        public ResourceNode[] Nodes;
    }
}
