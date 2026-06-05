namespace Riftborne.Core.Combat
{
    /// <summary>Damage school. Physical is mitigated by armor; Magic by magic resist; Pure is unmitigated.</summary>
    public enum DamageType
    {
        Physical,
        Magic,
        Pure
    }

    /// <summary>An immutable damage packet carrying who dealt it (for kill attribution / XP).</summary>
    public readonly struct DamageInfo
    {
        public readonly float Amount;
        public readonly DamageType Type;
        public readonly int AttackerId;
        public readonly int AttackerOwnerId;

        public DamageInfo(float amount, DamageType type, int attackerId, int attackerOwnerId)
        {
            Amount = amount;
            Type = type;
            AttackerId = attackerId;
            AttackerOwnerId = attackerOwnerId;
        }
    }
}
