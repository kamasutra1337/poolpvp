using System;

namespace Riftborne.Core.Events
{
    /// <summary>
    /// Typed publish/subscribe bus for decoupled gameplay signals.
    /// Systems publish value-type signals; subscribers react without holding
    /// direct references to publishers.
    /// </summary>
    public interface IEventBus
    {
        void Subscribe<T>(Action<T> handler);
        void Unsubscribe<T>(Action<T> handler);
        void Publish<T>(T message);
    }
}
