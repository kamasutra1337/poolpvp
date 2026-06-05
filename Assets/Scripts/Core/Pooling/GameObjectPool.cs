using System.Collections.Generic;
using UnityEngine;

namespace Riftborne.Core.Pooling
{
    /// <summary>
    /// Default pool implementation. Each pooled instance is tagged with a
    /// <see cref="PooledItem"/> marker that remembers its source prefab so
    /// <see cref="Release"/> can return it to the correct queue.
    /// </summary>
    public sealed class GameObjectPool : IObjectPool
    {
        /// <summary>Internal marker linking an instance back to its prefab queue.</summary>
        public sealed class PooledItem : MonoBehaviour
        {
            public GameObject Prefab;
        }

        private readonly Dictionary<GameObject, Queue<GameObject>> _pools = new();
        private readonly Transform _root;

        public GameObjectPool(Transform root) => _root = root;

        public void Prewarm(GameObject prefab, int count)
        {
            if (prefab == null) return;
            var queue = GetQueue(prefab);
            for (int i = 0; i < count; i++)
            {
                var go = CreateInstance(prefab);
                go.SetActive(false);
                queue.Enqueue(go);
            }
        }

        public GameObject Get(GameObject prefab, Vector3 position, Quaternion rotation)
        {
            if (prefab == null) return null;
            var queue = GetQueue(prefab);
            GameObject instance = queue.Count > 0 ? queue.Dequeue() : CreateInstance(prefab);

            var t = instance.transform;
            t.SetParent(null, false);
            t.SetPositionAndRotation(position, rotation);
            instance.SetActive(true);
            return instance;
        }

        public void Release(GameObject instance)
        {
            if (instance == null) return;

            if (!instance.TryGetComponent(out PooledItem item) || item.Prefab == null)
            {
                Object.Destroy(instance);
                return;
            }

            instance.SetActive(false);
            instance.transform.SetParent(_root, false);
            GetQueue(item.Prefab).Enqueue(instance);
        }

        private Queue<GameObject> GetQueue(GameObject prefab)
        {
            if (!_pools.TryGetValue(prefab, out var queue))
            {
                queue = new Queue<GameObject>();
                _pools[prefab] = queue;
            }
            return queue;
        }

        private GameObject CreateInstance(GameObject prefab)
        {
            var go = Object.Instantiate(prefab, _root);
            if (!go.TryGetComponent(out PooledItem item))
                item = go.AddComponent<PooledItem>();
            item.Prefab = prefab;
            return go;
        }
    }
}
