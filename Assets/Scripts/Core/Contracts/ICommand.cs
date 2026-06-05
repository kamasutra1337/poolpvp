namespace Riftborne.Core.Contracts
{
    /// <summary>
    /// Command pattern. In Phase 6 the same command objects become the unit of
    /// network replication (deterministic, serializable orders).
    /// </summary>
    public interface ICommand
    {
        void Execute();
    }
}
