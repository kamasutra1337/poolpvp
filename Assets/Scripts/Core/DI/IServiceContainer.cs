using System;

namespace Riftborne.Core.DI
{
    /// <summary>
    /// Minimal dependency-injection container abstraction.
    /// Kept intentionally small (no external package) but structured so it can be
    /// swapped for VContainer/Zenject later without touching call sites.
    /// </summary>
    public interface IServiceContainer
    {
        /// <summary>Register an already-constructed instance as a singleton.</summary>
        void RegisterInstance<TService>(TService instance);

        /// <summary>Register <typeparamref name="TImpl"/> as the singleton implementation of <typeparamref name="TService"/>.</summary>
        void RegisterSingleton<TService, TImpl>() where TImpl : TService;

        /// <summary>Register a concrete type as its own singleton.</summary>
        void RegisterSingleton<TService>();

        /// <summary>Register a transient implementation (new instance per resolve).</summary>
        void RegisterTransient<TService, TImpl>() where TImpl : TService;

        /// <summary>Register a factory delegate used to build the service.</summary>
        void RegisterFactory<TService>(Func<IServiceContainer, TService> factory);

        TService Resolve<TService>();
        object Resolve(Type type);
        bool IsRegistered(Type type);
    }
}
