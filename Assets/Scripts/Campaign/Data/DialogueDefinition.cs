using System;
using UnityEngine;

namespace Riftborne.Campaign.Data
{
    /// <summary>One spoken line: who, what, and how long before it auto-advances.</summary>
    [Serializable]
    public struct DialogueLine
    {
        public string speaker;
        [TextArea] public string text;
        [Tooltip("0 = wait for a tap; >0 = auto-advance after this many seconds.")]
        public float autoAdvanceSeconds;
    }

    /// <summary>
    /// An ordered dialogue sequence. Designers create assets via
    /// Assets &gt; Create &gt; Riftborne/Campaign &gt; Dialogue. (Localization is a refinement;
    /// the slice uses literal strings.)
    /// </summary>
    [CreateAssetMenu(menuName = "Riftborne/Campaign/Dialogue", fileName = "DialogueDefinition")]
    public sealed class DialogueDefinition : ScriptableObject
    {
        public string dialogueId = "dialogue_id";
        public DialogueLine[] lines;
    }
}
