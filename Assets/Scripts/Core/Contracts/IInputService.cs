using UnityEngine;

namespace Riftborne.Core.Contracts
{
    public enum PointerPhase { Began, Moved, Stationary, Ended, Canceled }

    /// <summary>A single pointer (touch or mouse) sample for the current frame.</summary>
    public readonly struct PointerSample
    {
        public readonly int Id;
        public readonly Vector2 Position;
        public readonly PointerPhase Phase;

        public PointerSample(int id, Vector2 position, PointerPhase phase)
        {
            Id = id;
            Position = position;
            Phase = phase;
        }
    }

    /// <summary>
    /// Raw pointer source. Abstracts touch vs mouse so the rest of the game is
    /// device-agnostic. Higher-level gestures are derived in GestureService.
    /// </summary>
    public interface IInputService
    {
        int PointerCount { get; }
        PointerSample GetPointer(int index);
        bool TryGetPrimary(out PointerSample pointer);
    }
}
