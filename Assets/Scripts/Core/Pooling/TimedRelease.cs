using UnityEngine;

namespace Riftborne.Core.Pooling
{
    /// <summary>
    /// Returns a pooled GameObject (e.g. an ability VFX) to its pool after a lifetime,
    /// keeping transient effects on the pooling path instead of Instantiate/Destroy.
    /// </summary>
    public sealed class TimedRelease : MonoBehaviour
    {
        private IObjectPool _pool;
        private float _remaining;
        private bool _active;

        public void Begin(IObjectPool pool, float seconds)
        {
            _pool = pool;
            _remaining = seconds;
            _active = true;
        }

        private void Update()
        {
            if (!_active) return;
            _remaining -= Time.deltaTime;
            if (_remaining > 0f) return;

            _active = false;
            _pool?.Release(gameObject);
        }
    }
}
