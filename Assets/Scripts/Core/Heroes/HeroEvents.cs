namespace Riftborne.Core.Heroes
{
    /// <summary>Published when a hero gains experience.</summary>
    public readonly struct ExperienceGainedEvent
    {
        public readonly int HeroId;
        public readonly int Amount;
        public readonly int TotalXp;
        public readonly int Level;

        public ExperienceGainedEvent(int heroId, int amount, int totalXp, int level)
        {
            HeroId = heroId;
            Amount = amount;
            TotalXp = totalXp;
            Level = level;
        }
    }

    /// <summary>Published when a hero gains a level.</summary>
    public readonly struct HeroLeveledEvent
    {
        public readonly int HeroId;
        public readonly int NewLevel;

        public HeroLeveledEvent(int heroId, int newLevel)
        {
            HeroId = heroId;
            NewLevel = newLevel;
        }
    }

    /// <summary>Published when a hero casts an ability.</summary>
    public readonly struct AbilityCastEvent
    {
        public readonly int HeroId;
        public readonly string AbilityId;
        public readonly int Rank;

        public AbilityCastEvent(int heroId, string abilityId, int rank)
        {
            HeroId = heroId;
            AbilityId = abilityId;
            Rank = rank;
        }
    }
}
