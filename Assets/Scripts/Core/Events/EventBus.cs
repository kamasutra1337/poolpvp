using System;
using System.Collections.Generic;

namespace Riftborne.Core.Events
{
    /// <summary>
    /// Default <see cref="IEventBus"/> implementation backed by per-type handler lists.
    /// Publish iterates in reverse so a handler may safely unsubscribe itself mid-dispatch.
    /// </summary>
    public sealed class EventBus : IEventBus
    {
        private readonly Dictionary<Type, List<Delegate>> _handlers = new();

        public void Subscribe<T>(Action<T> handler)
        {
            if (handler == null) return;
            var key = typeof(T);
            if (!_handlers.TryGetValue(key, out var list))
            {
                list = new List<Delegate>();
                _handlers[key] = list;
            }
            list.Add(handler);
        }

        public void Unsubscribe<T>(Action<T> handler)
        {
            if (handler == null) return;
            if (_handlers.TryGetValue(typeof(T), out var list))
                list.Remove(handler);
        }

        public void Publish<T>(T message)
        {
            if (!_handlers.TryGetValue(typeof(T), out var list) || list.Count == 0)
                return;

            for (int i = list.Count - 1; i >= 0; i--)
                ((Action<T>)list[i]).Invoke(message);
        }
    }
}
