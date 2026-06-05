namespace Riftborne.Core.DI
{
    /// <summary>
    /// Implemented by scene MonoBehaviours that need services from the container.
    /// MonoBehaviours cannot use constructor injection, so the bootstrap resolves
    /// the graph and calls <see cref="Inject"/> on every IInjectable in the scene.
    /// </summary>
    public interface IInjectable
    {
        void Inject(IServiceContainer container);
    }
}
