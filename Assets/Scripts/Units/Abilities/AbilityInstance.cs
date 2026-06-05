using Riftborne.Core.Combat;

namespace Riftborne.Units.Abilities
{
    /// <summary>Per-hero runtime state for one ability: current rank + cooldown.</summary>
    public sealed class AbilityInstance
    {
        public AbilityDefinition Definition { get; }
        public int Rank { get; private set; }
        public CooldownTimer Cooldown { get; } = new();

        public AbilityInstance(AbilityDefinition definition)
        {
            Definition = definition;
            Rank = 0;
        }

        public bool IsLearned => Rank > 0;
        public bool IsReady => Cooldown.IsReady;

        public bool CanRankUp(int heroLevel)
            => Rank < Definition.maxRank && heroLevel >= Definition.RequiredLevel(Rank + 1);

        public void RankUp() => Rank++;
        public void Tick(float deltaTime) => Cooldown.Tick(deltaTime);
    }
}
