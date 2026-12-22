"""Generated journeys must consist of steps the runner can actually perform."""

from app.engine.execution.runner import FlowRunner
from app.engine.exploration.agent.journey_synthesizer import JourneySynthesizer
from app.engine.exploration.agent.understanding import ApplicationUnderstanding, EpistemicState


def test_confirmed_capability_replays_recorded_actions():
    und = ApplicationUnderstanding()
    und.record_capability(
        name="Create report",
        user_goal="Create a report",
        state=EpistemicState.OBSERVED,
        entry_url="https://app.test/dashboard",
    )
    und.confirm_capability(
        "Create report",
        {"action": "click_control", "target": {"text": "Create report", "selector": "#new"}},
        "Navigated to /reports/new",
    )

    mission = JourneySynthesizer(und).synthesize_journeys()[0]
    runner = FlowRunner()
    actions = [runner._normalize_step(s, "https://app.test") for s in mission.steps]

    assert actions == [
        {"type": "navigate", "target": {}, "value": "https://app.test/dashboard"},
        {"type": "click", "target": {"css": "#new", "text": "Create report"}},
    ]


def test_previously_saved_control_action_clicks_the_control():
    action = FlowRunner()._normalize_step({"type": "control_action", "control": "Export"}, "https://app.test")
    assert action == {"type": "click", "target": {"text": "Export"}}
