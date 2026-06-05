using Riftborne.Core.Contracts;
using UnityEngine;

namespace Riftborne.Gameplay.Input
{
    /// <summary>
    /// <see cref="IInputService"/> built on Unity's legacy Input (works out of the box
    /// in the editor with the mouse and on device with touch). Isolated here so the
    /// project can migrate to the new Input System without touching gameplay code.
    /// NOTE: set Player Settings &gt; Active Input Handling = "Both" (or "Input Manager").
    /// </summary>
    public sealed class TouchInputService : IInputService
    {
        public int PointerCount
        {
            get
            {
                if (UnityEngine.Input.touchCount > 0)
                    return UnityEngine.Input.touchCount;
#if UNITY_EDITOR || UNITY_STANDALONE
                return UnityEngine.Input.GetMouseButton(0) || UnityEngine.Input.GetMouseButtonUp(0) ? 1 : 0;
#else
                return 0;
#endif
            }
        }

        public PointerSample GetPointer(int index)
        {
            if (UnityEngine.Input.touchCount > 0)
                return FromTouch(UnityEngine.Input.GetTouch(index));
#if UNITY_EDITOR || UNITY_STANDALONE
            return FromMouse();
#else
            return default;
#endif
        }

        public bool TryGetPrimary(out PointerSample pointer)
        {
            if (PointerCount > 0)
            {
                pointer = GetPointer(0);
                return true;
            }
            pointer = default;
            return false;
        }

        private static PointerSample FromTouch(Touch touch)
        {
            PointerPhase phase = touch.phase switch
            {
                TouchPhase.Began => PointerPhase.Began,
                TouchPhase.Moved => PointerPhase.Moved,
                TouchPhase.Stationary => PointerPhase.Stationary,
                TouchPhase.Ended => PointerPhase.Ended,
                _ => PointerPhase.Canceled
            };
            return new PointerSample(touch.fingerId, touch.position, phase);
        }

#if UNITY_EDITOR || UNITY_STANDALONE
        private static PointerSample FromMouse()
        {
            Vector2 pos = UnityEngine.Input.mousePosition;
            PointerPhase phase;
            if (UnityEngine.Input.GetMouseButtonDown(0)) phase = PointerPhase.Began;
            else if (UnityEngine.Input.GetMouseButtonUp(0)) phase = PointerPhase.Ended;
            else if (UnityEngine.Input.GetMouseButton(0)) phase = PointerPhase.Moved;
            else phase = PointerPhase.Stationary;
            return new PointerSample(0, pos, phase);
        }
#endif
    }
}
