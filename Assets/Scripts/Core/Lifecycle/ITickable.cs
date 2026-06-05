namespace Riftborne.Core.Lifecycle
{
    /// <summary>
    /// Receives a per-frame Tick driven by the bootstrap's Update loop.
    /// Use this for pure (non-MonoBehaviour) services that need to run each frame,
    /// keeping update order deterministic and centrally controlled.
    /// </summary>
    public interface ITickable
    {
        void Tick(float deltaTime);
    }
}
