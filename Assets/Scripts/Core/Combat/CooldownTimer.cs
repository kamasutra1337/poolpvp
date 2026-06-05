using UnityEngine;

namespace Riftborne.Core.Combat
{
    /// <summary>
    /// A reusable countdown for ability/item cooldowns and attack timers.
    /// Tick it each frame; query <see cref="IsReady"/> and <see cref="Progress01"/>.
    /// </summary>
    public sealed class CooldownTimer
    {
        private float _remaining;

        public float Duration { get; private set; }
        public float Remaining => _remaining;
        public bool IsReady => _remaining <= 0f;
        public float Progress01 => Duration > 0f ? Mathf.Clamp01(1f - _remaining / Duration) : 1f;

        public void Start(float duration)
        {
            Duration = Mathf.Max(0f, duration);
            _remaining = Duration;
        }

        public void Tick(float deltaTime)
        {
            if (_remaining > 0f) _remaining -= deltaTime;
        }

        public void Reset() => _remaining = 0f;
    }
}
