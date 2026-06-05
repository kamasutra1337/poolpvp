using Riftborne.Core.Combat;
using Riftborne.Core.Common;
using Riftborne.Core.Contracts;
using Riftborne.Core.DI;
using Riftborne.Core.Economy;
using Riftborne.Gameplay.Abilities;
using Riftborne.Gameplay.Buildings;
using Riftborne.Gameplay.Selection;
using Riftborne.Units;
using Riftborne.Units.Abilities;
using Riftborne.Units.Heroes;
using Riftborne.Units.Items;
using UnityEngine;

namespace Riftborne.App
{
    /// <summary>
    /// Dev-only IMGUI panel to exercise Phases 2–3 without a real HUD: resources, worker/hero
    /// spawning, building placement/production, hero level/abilities/items, and a damage button
    /// to test death + XP. Replaced by the proper UI in Phase 7.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class DevSandbox : MonoBehaviour, IInjectable
    {
        [Header("Economy / units")]
        [SerializeField] private bool showPanel = true;
        [SerializeField] private UnitDefinition workerToSpawn;
        [SerializeField] private UnitDefinition unitToTrain;
        [SerializeField] private BuildingDefinition buildingToPlace;
        [SerializeField] private BuildingPlacementController placement;
        [SerializeField] private Vector3 workerSpawnPoint = new Vector3(2f, 0f, 2f);

        [Header("Heroes")]
        [SerializeField] private HeroDefinition heroToSpawn;
        [SerializeField] private ItemDefinition itemToGive;
        [SerializeField] private AbilityInputController abilityInput;
        [SerializeField] private Vector3 heroSpawnPoint = new Vector3(-2f, 0f, 2f);

        private IResourceLedger _ledger;
        private SelectionService _selection;
        private UnitFactory _factory;

        public void Inject(IServiceContainer container)
        {
            _ledger = container.Resolve<IResourceLedger>();
            _selection = container.Resolve<SelectionService>();
            _factory = container.Resolve<UnitFactory>();
        }

        private void OnGUI()
        {
            if (!showPanel || _ledger == null) return;

            const int id = PlayerConstants.LocalPlayerId;
            GUILayout.BeginArea(new Rect(10, 10, 250, 520), GUI.skin.box);
            GUILayout.Label("<b>RIFTBORNE — Dev Sandbox</b>");

            if (_ledger.IsRegistered(id))
            {
                ResourceSnapshot r = _ledger.Get(id);
                GUILayout.Label($"Gold: {r.Gold}   Wood: {r.Wood}   Food: {r.FoodUsed}/{r.FoodCap}");
            }

            if (GUILayout.Button("+200 Gold")) _ledger.Add(id, ResourceType.Gold, 200);
            if (GUILayout.Button("+200 Wood")) _ledger.Add(id, ResourceType.Wood, 200);
            if (GUILayout.Button("Spawn Worker") && workerToSpawn != null)
                _factory.Spawn(workerToSpawn, id, workerSpawnPoint, Quaternion.identity);
            if (GUILayout.Button("Place Building") && placement != null && buildingToPlace != null)
                placement.BeginPlacement(buildingToPlace, id);
            if (GUILayout.Button("Train at selected") && unitToTrain != null)
                TrainAtSelected();
            if (GUILayout.Button("Spawn Hero") && heroToSpawn != null)
                _factory.Spawn(heroToSpawn, id, heroSpawnPoint, Quaternion.identity);
            if (GUILayout.Button("Damage selected (150)")) DamageSelected();

            DrawHeroSection();
            GUILayout.EndArea();
        }

        private void DrawHeroSection()
        {
            Hero hero = FindSelected<Hero>();
            if (hero == null || !hero.IsValid) return;

            GUILayout.Space(6);
            GUILayout.Label($"<b>{hero.Definition.displayName}</b>");
            GUILayout.Label($"Lv {hero.Level}  XP {hero.CurrentXp}  AP {hero.AbilityPoints}");
            GUILayout.Label($"Mana {Mathf.RoundToInt(hero.CurrentMana)}/{Mathf.RoundToInt(hero.MaxMana)}  HP {Mathf.RoundToInt(hero.Unit.Stats.Health)}/{Mathf.RoundToInt(hero.Unit.Stats.MaxHealth)}");

            AbilityBook book = hero.GetComponent<AbilityBook>();
            if (book != null)
            {
                for (int i = 0; i < book.Abilities.Count; i++)
                {
                    AbilityInstance inst = book.Abilities[i];
                    GUILayout.BeginHorizontal();
                    GUILayout.Label($"{i}:{inst.Definition.displayName} R{inst.Rank}", GUILayout.Width(140));
                    if (GUILayout.Button("Lv", GUILayout.Width(34))) book.TryLearn(i);
                    if (GUILayout.Button("Cast", GUILayout.Width(50))) CastAbility(book, i, hero);
                    GUILayout.EndHorizontal();
                }
            }

            Inventory inv = hero.GetComponent<Inventory>();
            if (inv != null)
            {
                if (GUILayout.Button("Give item") && itemToGive != null) inv.AddItem(itemToGive);
                if (GUILayout.Button("Use slot 0")) inv.TryUse(0, null, hero.transform.position);
            }
        }

        private void CastAbility(AbilityBook book, int index, Hero hero)
        {
            if (abilityInput != null) abilityInput.BeginCast(book, index);
            else book.TryCast(index, null, hero.transform.position);
        }

        private void TrainAtSelected()
        {
            ProductionComponent producer = FindSelected<ProductionComponent>();
            if (producer != null) producer.TryQueue(unitToTrain);
            else Debug.LogWarning("[DevSandbox] No production building selected.");
        }

        private void DamageSelected()
        {
            var selected = _selection.Selected;
            var packet = new DamageInfo(150f, DamageType.Physical, 0, PlayerConstants.LocalPlayerId);
            for (int i = 0; i < selected.Count; i++)
                if (selected[i].Transform.TryGetComponent(out IDamageable damageable) && damageable.IsAlive)
                    damageable.TakeDamage(packet);
        }

        private T FindSelected<T>() where T : Component
        {
            var selected = _selection.Selected;
            for (int i = 0; i < selected.Count; i++)
                if (selected[i].Transform.TryGetComponent(out T component))
                    return component;
            return null;
        }
    }
}
