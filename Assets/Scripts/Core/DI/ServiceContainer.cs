using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;

namespace Riftborne.Core.DI
{
    /// <summary>
    /// Lightweight reflection-based DI container.
    /// Supports instance/singleton/transient/factory registration and greedy
    /// constructor injection. Not thread-safe — build the graph on the main thread
    /// during bootstrap, then resolve.
    /// </summary>
    public sealed class ServiceContainer : IServiceContainer
    {
        private enum Lifetime { Singleton, Transient }

        private sealed class Registration
        {
            public Type ImplementationType;
            public Func<IServiceContainer, object> Factory;
            public Lifetime Lifetime;
            public object Instance;
        }

        private readonly Dictionary<Type, Registration> _registrations = new();

        public void RegisterInstance<TService>(TService instance)
        {
            _registrations[typeof(TService)] = new Registration
            {
                Lifetime = Lifetime.Singleton,
                Instance = instance,
                ImplementationType = instance?.GetType()
            };
        }

        public void RegisterSingleton<TService, TImpl>() where TImpl : TService
            => Register(typeof(TService), typeof(TImpl), Lifetime.Singleton);

        public void RegisterSingleton<TService>()
            => Register(typeof(TService), typeof(TService), Lifetime.Singleton);

        public void RegisterTransient<TService, TImpl>() where TImpl : TService
            => Register(typeof(TService), typeof(TImpl), Lifetime.Transient);

        public void RegisterFactory<TService>(Func<IServiceContainer, TService> factory)
        {
            _registrations[typeof(TService)] = new Registration
            {
                Lifetime = Lifetime.Singleton,
                Factory = c => factory(c)
            };
        }

        private void Register(Type service, Type impl, Lifetime lifetime)
        {
            _registrations[service] = new Registration
            {
                ImplementationType = impl,
                Lifetime = lifetime
            };
        }

        public bool IsRegistered(Type type) => _registrations.ContainsKey(type);

        public TService Resolve<TService>() => (TService)Resolve(typeof(TService));

        public object Resolve(Type type)
        {
            if (!_registrations.TryGetValue(type, out var reg))
                throw new InvalidOperationException(
                    $"[ServiceContainer] No registration for '{type.FullName}'. Register it in an IInstaller.");

            if (reg.Lifetime == Lifetime.Singleton && reg.Instance != null)
                return reg.Instance;

            object instance = reg.Factory != null
                ? reg.Factory(this)
                : Instantiate(reg.ImplementationType);

            if (reg.Lifetime == Lifetime.Singleton)
                reg.Instance = instance;

            return instance;
        }

        private object Instantiate(Type implementationType)
        {
            var ctor = implementationType
                .GetConstructors(BindingFlags.Public | BindingFlags.Instance)
                .OrderByDescending(c => c.GetParameters().Length)
                .FirstOrDefault();

            if (ctor == null)
                return Activator.CreateInstance(implementationType);

            var parameters = ctor.GetParameters();
            var args = new object[parameters.Length];
            for (int i = 0; i < parameters.Length; i++)
                args[i] = Resolve(parameters[i].ParameterType);

            return ctor.Invoke(args);
        }
    }
}
