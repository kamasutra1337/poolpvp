using System;
using Riftborne.Units.Heroes;

namespace Riftborne.Units.Abilities
{
    public enum AbilityKind { Active, Passive, Ultimate }

    public enum TargetingMode { None, Self, Unit, Point }

    /// <summary>What an active ability does on cast (status-effect kinds arrive in a later pass).</summary>
    public enum AbilityEffectKind { Damage, Heal, Shield }

    /// <summary>Scales an ability value by a hero attribute (e.g. Intelligence × 0.7 = spell power).</summary>
    [Serializable]
    public struct AttributeScaling
    {
        public HeroAttribute attribute;
        public float factor;
    }
}
