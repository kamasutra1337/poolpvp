using Riftborne.Core.Contracts;

namespace Riftborne.Gameplay.Commands
{
    /// <summary>
    /// Single entry point for issuing orders. In Phase 6 this becomes the seam where
    /// local commands are wrapped and replicated over Photon Fusion (authoritative).
    /// </summary>
    public sealed class CommandService
    {
        public void Issue(ICommand command) => command?.Execute();
    }
}
