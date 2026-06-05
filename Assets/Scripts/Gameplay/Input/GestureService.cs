using System;
using Riftborne.Core.Contracts;
using Riftborne.Core.Lifecycle;
using UnityEngine;

namespace Riftborne.Gameplay.Input
{
    /// <summary>
    /// Turns raw pointer samples into high-level RTS gestures:
    ///   - 1 finger tap            -&gt; <see cref="Tapped"/> (select / order)
    ///   - 1 finger drag           -&gt; <see cref="DragStarted"/>/<see cref="DragUpdated"/>/<see cref="DragEnded"/> (box select)
    ///   - 2 finger move           -&gt; <see cref="Panned"/> (camera pan)
    ///   - 2 finger pinch          -&gt; <see cref="Pinched"/> (camera zoom)
    /// Driven by the bootstrap tick loop, so order is deterministic and listeners
    /// react in the same frame the gesture is recognised.
    /// </summary>
    public sealed class GestureService : ITickable
    {
        // Tuning (pixel thresholds are DPI-normalised so a "tap" feels the same on any screen).
        private const float BaseDragThresholdPixels = 18f;
        private const float TapMaxSeconds = 0.3f;
        private const float ReferenceDpi = 320f;

        private readonly IInputService _input;
        private readonly float _dragThreshold;

        // One-finger state
        private bool _isPotentialTap;
        private bool _isDragging;
        private Vector2 _startPos;
        private float _startTime;

        // Two-finger state
        private bool _twoFingerActive;
        private Vector2 _prevPanCenter;
        private float _prevPinchDistance;

        public event Action<Vector2> Tapped;       // screen position
        public event Action<Vector2> DragStarted;  // screen position
        public event Action<Vector2> DragUpdated;  // current screen position
        public event Action<Rect> DragEnded;       // screen-space selection rect (y-up)
        public event Action<Vector2> Panned;       // delta in pixels (2-finger)
        public event Action<float> Pinched;        // delta distance in pixels (2-finger)

        public GestureService(IInputService input)
        {
            _input = input;
            float dpi = Screen.dpi > 1f ? Screen.dpi : ReferenceDpi;
            _dragThreshold = BaseDragThresholdPixels * (dpi / ReferenceDpi);
        }

        public void Tick(float deltaTime)
        {
            int count = _input.PointerCount;

            if (count >= 2)
            {
                CancelOneFinger();
                HandleTwoFinger();
                return;
            }

            _twoFingerActive = false;

            if (count == 1)
                HandleOneFinger(_input.GetPointer(0));
        }

        private void HandleOneFinger(PointerSample p)
        {
            switch (p.Phase)
            {
                case PointerPhase.Began:
                    _startPos = p.Position;
                    _startTime = Time.unscaledTime;
                    _isPotentialTap = true;
                    _isDragging = false;
                    break;

                case PointerPhase.Moved:
                case PointerPhase.Stationary:
                    if (!_isPotentialTap && !_isDragging) break;
                    float moved = (p.Position - _startPos).magnitude;
                    if (!_isDragging && moved > _dragThreshold)
                    {
                        _isDragging = true;
                        _isPotentialTap = false;
                        DragStarted?.Invoke(_startPos);
                    }
                    if (_isDragging)
                        DragUpdated?.Invoke(p.Position);
                    break;

                case PointerPhase.Ended:
                    if (_isDragging)
                    {
                        DragEnded?.Invoke(RectFromCorners(_startPos, p.Position));
                    }
                    else if (_isPotentialTap)
                    {
                        bool quick = Time.unscaledTime - _startTime <= TapMaxSeconds;
                        bool still = (p.Position - _startPos).magnitude <= _dragThreshold;
                        if (quick && still)
                            Tapped?.Invoke(p.Position);
                    }
                    _isDragging = false;
                    _isPotentialTap = false;
                    break;

                case PointerPhase.Canceled:
                    CancelOneFinger();
                    break;
            }
        }

        private void HandleTwoFinger()
        {
            PointerSample a = _input.GetPointer(0);
            PointerSample b = _input.GetPointer(1);

            Vector2 center = (a.Position + b.Position) * 0.5f;
            float distance = Vector2.Distance(a.Position, b.Position);

            if (!_twoFingerActive)
            {
                _twoFingerActive = true;
                _prevPanCenter = center;
                _prevPinchDistance = distance;
                return;
            }

            Vector2 panDelta = center - _prevPanCenter;
            if (panDelta.sqrMagnitude > 0.001f)
                Panned?.Invoke(panDelta);

            float pinchDelta = distance - _prevPinchDistance;
            if (Mathf.Abs(pinchDelta) > 0.001f)
                Pinched?.Invoke(pinchDelta);

            _prevPanCenter = center;
            _prevPinchDistance = distance;
        }

        private void CancelOneFinger()
        {
            _isDragging = false;
            _isPotentialTap = false;
        }

        private static Rect RectFromCorners(Vector2 a, Vector2 b)
            => Rect.MinMaxRect(
                Mathf.Min(a.x, b.x), Mathf.Min(a.y, b.y),
                Mathf.Max(a.x, b.x), Mathf.Max(a.y, b.y));
    }
}
