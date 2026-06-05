namespace Riftborne.Core.Lifecycle
{
    /// <summary>Receives a one-time Initialize() call after the container is built.</summary>
    public interface IInitializable
    {
        void Initialize();
    }
}
