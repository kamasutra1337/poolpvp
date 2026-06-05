using UnityEngine;

namespace Riftborne.Core.Combat
{
    /// <summary>Published when a unit/hero dies, carrying everything XP/death systems need.</summary>
    public readonly struct UnitDiedEvent
    {
        public readonly int UnitId;
        public readonly int OwnerId;
        public readonly int KillerId;
        public readonly int KillerOwnerId;
        public readonly int Bounty;
        public readonly bool IsHero;
        public readonly Vector3 Position;

        public UnitDiedEvent(int unitId, int ownerId, int killerId, int killerOwnerId,
            int bounty, bool isHero, Vector3 position)
        {
            UnitId = unitId;
            OwnerId = ownerId;
            KillerId = killerId;
            KillerOwnerId = killerOwnerId;
            Bounty = bounty;
            IsHero = isHero;
            Position = position;
        }
    }

    /// <summary>Published on each damage application (HUD floating numbers, threat, AI).</summary>
    public readonly struct DamageDealtEvent
    {
        public readonly int VictimId;
        public readonly int AttackerOwnerId;
        public readonly float Amount;

        public DamageDealtEvent(int victimId, int attackerOwnerId, float amount)
        {
            VictimId = victimId;
            AttackerOwnerId = attackerOwnerId;
            Amount = amount;
        }
    }
}
