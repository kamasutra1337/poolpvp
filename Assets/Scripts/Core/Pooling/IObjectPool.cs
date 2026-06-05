using UnityEngine;

namespace Riftborne.Core.Pooling
{
    /// <summary>
    /// Reuse-friendly pool for GameObjects (units, projectiles, VFX).
    /// Avoids per-spawn Instantiate/Destroy churn — critical for 60 FPS on mobile.
    /// </summary>
    public interface IObjectPool
    {
        GameObject Get(GameObject prefab, Vector3 position, Quaternion rotation);
        void Release(GameObject instance);
        void Prewarm(GameObject prefab, int count);
    }
}
