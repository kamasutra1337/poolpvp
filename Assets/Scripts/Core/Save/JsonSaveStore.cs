using UnityEngine;

namespace Riftborne.Core.Save
{
    /// <summary>
    /// Default <see cref="ISaveStore"/> backed by PlayerPrefs + JsonUtility. Good enough for
    /// campaign meta-progress on mobile; swap for persistentDataPath/file storage when
    /// mid-mission snapshots and profiles arrive (Phase 5 refinement).
    /// NOTE: JsonUtility serializes [Serializable] classes/structs only — no Dictionary/HashSet.
    /// </summary>
    public sealed class JsonSaveStore : ISaveStore
    {
        public void Save<T>(string key, T data)
        {
            PlayerPrefs.SetString(key, JsonUtility.ToJson(data));
            PlayerPrefs.Save();
        }

        public bool TryLoad<T>(string key, out T data) where T : class
        {
            data = default;
            if (!PlayerPrefs.HasKey(key)) return false;

            try
            {
                data = JsonUtility.FromJson<T>(PlayerPrefs.GetString(key));
                return data != null;
            }
            catch (System.Exception e)
            {
                Debug.LogWarning($"[JsonSaveStore] Failed to load '{key}': {e.Message}");
                data = default;
                return false;
            }
        }

        public bool Has(string key) => PlayerPrefs.HasKey(key);

        public void Delete(string key)
        {
            PlayerPrefs.DeleteKey(key);
            PlayerPrefs.Save();
        }
    }
}
