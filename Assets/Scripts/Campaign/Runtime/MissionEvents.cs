using Riftborne.Campaign.Data;

namespace Riftborne.Campaign.Runtime
{
    public readonly struct MissionStartedEvent
    {
        public readonly string MissionId;
        public readonly string Title;
        public MissionStartedEvent(string missionId, string title)
        {
            MissionId = missionId;
            Title = title;
        }
    }

    public readonly struct ObjectiveStateChangedEvent
    {
        public readonly int Index;
        public readonly ObjectiveState State;
        public readonly string Label;
        public readonly bool Optional;
        public ObjectiveStateChangedEvent(int index, ObjectiveState state, string label, bool optional)
        {
            Index = index;
            State = state;
            Label = label;
            Optional = optional;
        }
    }

    public readonly struct MissionEndedEvent
    {
        public readonly string MissionId;
        public readonly bool Won;
        public readonly float ElapsedSeconds;
        public readonly int Stars;
        public MissionEndedEvent(string missionId, bool won, float elapsedSeconds, int stars)
        {
            MissionId = missionId;
            Won = won;
            ElapsedSeconds = elapsedSeconds;
            Stars = stars;
        }
    }

    /// <summary>Raised by a trigger to present a dialogue sequence (DialoguePresenter subscribes).</summary>
    public readonly struct DialogueRequestedEvent
    {
        public readonly DialogueDefinition Dialogue;
        public DialogueRequestedEvent(DialogueDefinition dialogue) => Dialogue = dialogue;
    }
}
