using UnityEngine;

namespace Riftborne.Core.Common
{
    /// <summary>
    /// Cached physics layer masks. Create these layers in
    /// Project Settings &gt; Tags and Layers: "Ground" and "Selectable".
    /// </summary>
    public static class GameLayers
    {
        public const string GroundLayerName = "Ground";
        public const string SelectableLayerName = "Selectable";

        private static int _ground = -1;
        private static int _selectable = -1;

        public static int Ground => _ground >= 0 ? _ground : (_ground = LayerMask.GetMask(GroundLayerName));
        public static int Selectable => _selectable >= 0 ? _selectable : (_selectable = LayerMask.GetMask(SelectableLayerName));
    }
}
