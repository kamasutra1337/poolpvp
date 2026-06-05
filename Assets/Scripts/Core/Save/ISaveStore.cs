namespace Riftborne.Core.Save
{
    /// <summary>
    /// Persistent key-value store for serializable save payloads (campaign progress, settings).
    /// Implementations handle the storage backend + serialization so callers stay backend-agnostic.
    /// </summary>
    public interface ISaveStore
    {
        void Save<T>(string key, T data);
        bool TryLoad<T>(string key, out T data) where T : class;
        bool Has(string key);
        void Delete(string key);
    }
}
