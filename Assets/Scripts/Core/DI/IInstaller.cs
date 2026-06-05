namespace Riftborne.Core.DI
{
    /// <summary>
    /// Installs a cohesive set of bindings into the container.
    /// Compose multiple installers (core, gameplay, multiplayer, ...) per scene.
    /// </summary>
    public interface IInstaller
    {
        void InstallBindings(IServiceContainer container);
    }
}
