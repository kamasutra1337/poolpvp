using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Pooling;
using Riftborne.Core.Units;
using Riftborne.Units.Abilities;
using Riftborne.Units.Heroes;
using UnityEngine;

namespace Riftborne.Units.Items
{
    /// <summary>
    /// A hero's 6-slot inventory. Held items contribute stat modifiers (aggregated into the
    /// hero's stat bundle); active/consumable items cast their granted ability on use.
    /// </summary>
    [RequireComponent(typeof(Hero))]
    [DisallowMultipleComponent]
    public sealed class Inventory : MonoBehaviour, IInjectable
    {
        public const int SlotCount = 6;

        private readonly InventoryItem[] _slots = new InventoryItem[SlotCount];

        private Hero _hero;
        private UnitRegistry _registry;
        private IObjectPool _pool;

        public int Capacity => SlotCount;
        public InventoryItem GetSlot(int index) => index >= 0 && index < SlotCount ? _slots[index] : null;

        public void Inject(IServiceContainer container)
        {
            _hero = GetComponent<Hero>();
            _registry = container.Resolve<UnitRegistry>();
            _pool = container.Resolve<IObjectPool>();

            // Pooled/reused hero: start empty, then trigger a recompute so the final hero stats
            // are correct regardless of which component (Hero/AbilityBook/Inventory) injects last.
            for (int i = 0; i < SlotCount; i++) _slots[i] = null;
            _hero?.Recalculate();
        }

        public bool AddItem(ItemDefinition definition)
        {
            if (definition == null) return false;

            if (definition.IsStackable)
            {
                for (int i = 0; i < SlotCount; i++)
                    if (_slots[i] != null && _slots[i].Definition == definition && _slots[i].CanStackMore)
                    {
                        _slots[i].AddStack(1);
                        NotifyChanged();
                        return true;
                    }
            }

            for (int i = 0; i < SlotCount; i++)
                if (_slots[i] == null)
                {
                    _slots[i] = new InventoryItem(definition);
                    NotifyChanged();
                    return true;
                }

            return false; // inventory full
        }

        public void RemoveAt(int index)
        {
            if (index < 0 || index >= SlotCount || _slots[index] == null) return;
            _slots[index] = null;
            NotifyChanged();
        }

        public bool TryUse(int index, IDamageable target, Vector3 point)
        {
            if (index < 0 || index >= SlotCount) return false;
            InventoryItem item = _slots[index];
            if (item == null || item.Definition.effectType == ItemEffectType.None) return false;
            if (!item.Cooldown.IsReady) return false;

            ItemDefinition def = item.Definition;
            if (def.grantedActive != null && _hero != null)
                AbilityResolver.Execute(def.grantedActive, 1, _hero, target, point, _registry, _pool);

            item.Cooldown.Start(def.activeCooldown);

            if (def.IsConsumable && item.ConsumeOne())
                RemoveAt(index); // also notifies
            return true;
        }

        /// <summary>Adds all held items' stat modifiers into the hero's bundle (scaled by stack count).</summary>
        public void AggregateInto(StatBundle bundle)
        {
            for (int i = 0; i < SlotCount; i++)
            {
                InventoryItem item = _slots[i];
                if (item?.Definition.modifiers == null) continue;

                int stack = Mathf.Max(1, item.Stack);
                for (int m = 0; m < item.Definition.modifiers.Length; m++)
                {
                    StatModifier mod = item.Definition.modifiers[m];
                    bundle.Add(new StatModifier(mod.stat, mod.flat * stack, mod.percent * stack));
                }
            }
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            for (int i = 0; i < SlotCount; i++)
                _slots[i]?.Cooldown.Tick(dt);
        }

        private void NotifyChanged() => _hero?.Recalculate();
    }
}
