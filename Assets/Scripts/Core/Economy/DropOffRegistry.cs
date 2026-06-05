using System.Collections.Generic;
using UnityEngine;

namespace Riftborne.Core.Economy
{
    /// <summary>Tracks active drop-off buildings so a worker can find the nearest valid one.</summary>
    public sealed class DropOffRegistry
    {
        private readonly List<IResourceDropOff> _dropOffs = new();

        public void Register(IResourceDropOff dropOff)
        {
            if (dropOff != null && !_dropOffs.Contains(dropOff))
                _dropOffs.Add(dropOff);
        }

        public void Unregister(IResourceDropOff dropOff) => _dropOffs.Remove(dropOff);

        public IResourceDropOff FindNearest(int ownerId, ResourceType type, Vector3 from)
        {
            IResourceDropOff best = null;
            float bestSqr = float.MaxValue;

            for (int i = 0; i < _dropOffs.Count; i++)
            {
                IResourceDropOff d = _dropOffs[i];
                if (d.OwnerId != ownerId || !d.IsOperational || !d.Accepts(type))
                    continue;

                float sqr = (d.Position - from).sqrMagnitude;
                if (sqr < bestSqr)
                {
                    bestSqr = sqr;
                    best = d;
                }
            }
            return best;
        }
    }
}
