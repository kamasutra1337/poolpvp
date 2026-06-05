using UnityEngine;

namespace Riftborne.Net
{
    /// <summary>Discrete, wire-friendly order kinds (design §4).</summary>
    public enum NetCommandType : byte
    {
        Move,
        AttackMove,
        Attack,
        Stop,
        Produce,     // needs a DefinitionId catalog — deferred
        Build,       // needs a DefinitionId catalog — deferred
        CastAbility, // deferred
        SetRally     // deferred
    }

    /// <summary>
    /// A serializable, ID-referenced order. Units/targets are referenced by their network id
    /// (never by object), so the same command reconstructs identically on any peer (design §6).
    /// </summary>
    public struct NetCommand
    {
        public NetCommandType Type;
        public int OwnerPlayer;
        public int TargetUnitId; // 0 if none
        public Vector3 TargetPos;
        public int DataId;       // DefinitionId / AbilityId (for Produce/Build/Cast)
        public int[] Selection;  // ordered unit ids the command applies to
        public int Sequence;     // host orders by (tick, player, sequence)

        public static NetCommand Move(int owner, int[] selection, Vector3 pos, int seq) => new NetCommand
        {
            Type = NetCommandType.Move, OwnerPlayer = owner, Selection = selection, TargetPos = pos, Sequence = seq
        };

        public static NetCommand Attack(int owner, int[] selection, int targetUnitId, int seq) => new NetCommand
        {
            Type = NetCommandType.Attack, OwnerPlayer = owner, Selection = selection, TargetUnitId = targetUnitId, Sequence = seq
        };

        public static NetCommand StopOrder(int owner, int[] selection, int seq) => new NetCommand
        {
            Type = NetCommandType.Stop, OwnerPlayer = owner, Selection = selection, Sequence = seq
        };
    }
}
