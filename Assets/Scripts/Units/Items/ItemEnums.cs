namespace Riftborne.Units.Items
{
    public enum ItemCategory { Weapon, Armor, Artifact, Consumable }

    public enum ItemRarity { Common, Rare, Epic }

    public enum ItemEffectType { None, Active, Consume }

    /// <summary>Stats that items, passives, and hero attributes feed into.</summary>
    public enum StatType
    {
        AttackDamage,
        MaxHealth,
        Armor,
        MagicResist,
        MaxMana,
        SpellPower,
        AttackSpeed,
        MoveSpeed,
        HpRegen,
        ManaRegen
    }
}
