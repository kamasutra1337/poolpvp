using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using UnityEngine;

namespace Riftborne.Units.Economy
{
    /// <summary>
    /// Worker gather loop: <c>MoveToNode → Gather → MoveToDropOff → Deposit → repeat</c>.
    /// Depends only on Core contracts and a <see cref="ResourceNode"/>, so it never
    /// references the Building (Gameplay) type — drop-offs come from the registry.
    /// Add this alongside <see cref="Riftborne.Units.Unit"/> and an IUnitMovement.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class Harvester : MonoBehaviour, IInjectable
    {
        private enum State { Idle, MovingToNode, Gathering, MovingToDropOff, Depositing }

        [SerializeField] private float interactRange = 1.6f;

        private IUnitMovement _movement;
        private ISelectable _selectable;
        private IResourceLedger _ledger;
        private DropOffRegistry _dropOffs;

        private State _state = State.Idle;
        private ResourceNode _node;
        private IResourceDropOff _dropOff;
        private int _carriedAmount;
        private ResourceType _carriedType;
        private float _gatherTimer;

        public bool IsHarvesting => _state != State.Idle;
        private int OwnerId => _selectable?.OwnerId ?? 0;

        private void Awake()
        {
            _movement = GetComponent<IUnitMovement>();
            _selectable = GetComponent<ISelectable>();
        }

        public void Inject(IServiceContainer container)
        {
            _ledger = container.Resolve<IResourceLedger>();
            _dropOffs = container.Resolve<DropOffRegistry>();
        }

        public void AssignNode(ResourceNode node)
        {
            if (node == null) return;
            _node = node;
            _state = State.MovingToNode;
            _movement?.MoveTo(node.Position);
        }

        public void StopHarvesting()
        {
            _state = State.Idle;
            _node = null;
            _movement?.Stop();
        }

        private void Update()
        {
            switch (_state)
            {
                case State.MovingToNode: TickMovingToNode(); break;
                case State.Gathering: TickGathering(); break;
                case State.MovingToDropOff: TickMovingToDropOff(); break;
                case State.Depositing: TickDepositing(); break;
            }
        }

        private void TickMovingToNode()
        {
            if (_node == null || _node.IsDepleted) { _state = State.Idle; return; }
            if (!WithinRange(_node.Position)) return;

            _movement?.Stop();
            _gatherTimer = _node.TripGatherSeconds;
            _state = State.Gathering;
        }

        private void TickGathering()
        {
            if (_node == null) { _state = State.Idle; return; }

            _gatherTimer -= Time.deltaTime;
            if (_gatherTimer > 0f) return;

            // Confirm a delivery target BEFORE extracting, so a finite node never loses
            // resources when there is nowhere to deposit them.
            _carriedType = _node.ResourceType;
            IResourceDropOff target = _dropOffs.FindNearest(OwnerId, _carriedType, transform.position);
            if (target == null) { _state = State.Idle; return; } // wait for a drop-off; node untouched

            _carriedAmount = _node.Extract();
            if (_carriedAmount <= 0) { _state = State.Idle; return; }

            _dropOff = target;
            _movement?.MoveTo(_dropOff.Position);
            _state = State.MovingToDropOff;
        }

        private void TickMovingToDropOff()
        {
            if (_dropOff == null || !_dropOff.IsOperational)
            {
                _dropOff = _dropOffs.FindNearest(OwnerId, _carriedType, transform.position);
                // Keep carrying and retry next frame rather than discarding the load.
                if (_dropOff == null) return;
                _movement?.MoveTo(_dropOff.Position);
            }

            if (WithinRange(_dropOff.Position))
            {
                _movement?.Stop();
                _state = State.Depositing;
            }
        }

        private void TickDepositing()
        {
            _ledger.Add(OwnerId, _carriedType, _carriedAmount);
            _carriedAmount = 0;

            if (_node != null && !_node.IsDepleted)
            {
                _movement?.MoveTo(_node.Position);
                _state = State.MovingToNode;
            }
            else
            {
                _state = State.Idle;
            }
        }

        private bool WithinRange(Vector3 target)
        {
            Vector3 flat = new Vector3(target.x, transform.position.y, target.z);
            return (flat - transform.position).sqrMagnitude <= interactRange * interactRange;
        }
    }
}
