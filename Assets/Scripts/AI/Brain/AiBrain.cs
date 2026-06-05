using Riftborne.AI.Economy;
using Riftborne.AI.Military;
using UnityEngine;

namespace Riftborne.AI.Brain
{
    /// <summary>
    /// One AI player. Driven by <see cref="AiService"/> at a low cadence (not per-frame): it
    /// rebuilds its world snapshot, then runs the economy and military layers. Heavy work is
    /// gated behind the difficulty's reaction delay so a 60 FPS frame budget is preserved.
    /// </summary>
    public sealed class AiBrain
    {
        private readonly AiContext _context;
        private readonly AiSnapshotBuilder _builder;
        private readonly AiWorldSnapshot _snapshot = new();
        private readonly AiEconomyManager _economy = new();
        private readonly AiMilitaryManager _military = new();

        private float _accumulator;

        public AiBrain(AiContext context, AiSnapshotBuilder builder)
        {
            _context = context;
            _builder = builder;
        }

        public void Tick(float deltaTime)
        {
            float interval = _context.Profile != null && _context.Profile.difficulty != null
                ? Mathf.Max(0.1f, _context.Profile.difficulty.reactionDelay)
                : 0.25f;

            _accumulator += deltaTime;
            if (_accumulator < interval) return;
            _accumulator = 0f;

            _builder.Build(_snapshot, _context.OwnerId, _context.BasePosition);
            _economy.Evaluate(_snapshot, _context);
            _military.Evaluate(_snapshot, _context);
        }
    }
}
