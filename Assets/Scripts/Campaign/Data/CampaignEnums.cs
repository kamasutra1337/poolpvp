namespace Riftborne.Campaign.Data
{
    /// <summary>What a primary/bonus objective tracks.</summary>
    public enum ObjectiveKind
    {
        DestroyAllEnemies, // no enemy units/buildings of the target owner remain
        Survive,           // outlast a duration
        ReachLocation,     // a player unit (or hero) reaches an area
        CollectGold        // player Gold reaches a threshold
    }

    /// <summary>Runtime state of an objective.</summary>
    public enum ObjectiveState { Active, Completed, Failed }

    /// <summary>A condition that loses the mission when met.</summary>
    public enum LoseConditionKind
    {
        PlayerEliminated, // the player has no units or buildings left
        HeroDied,         // a player hero died
        TimeLimit         // the mission ran past a time limit
    }

    /// <summary>What event a trigger waits for.</summary>
    public enum TriggerCondition
    {
        OnStart,             // fires once at mission start
        OnTimer,             // fires once after N elapsed seconds
        OnObjectiveComplete  // fires once when a given objective completes
    }

    /// <summary>What a fired trigger does.</summary>
    public enum TriggerActionKind
    {
        SpawnWave,          // spawn units at a position for an owner
        ShowDialogue,       // present a dialogue sequence
        GrantResources,     // give the player Gold/Wood
        EndMissionVictory,  // force a win
        EndMissionDefeat    // force a loss
    }

    /// <summary>Scoring/UI hint; win/lose is always expressed via objectives + lose conditions.</summary>
    public enum MissionType { DestroyEnemy, DefendBase, Survival, HeroEscort, Hybrid }
}
