"""Generated journeys must consist of steps the runner can actually perform."""

import json
import uuid

from app.engine.execution.runner import FlowRunner
from app.engine.exploration.explorer import ExplorationEngine
from app.modules.exploration.schemas import DiscoveredMission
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


def test_forms_with_bare_field_names_are_summarised():
    """The page observer reports form fields as strings."""
    engine = ExplorationEngine(exploration_id=uuid.uuid4(), url="https://app.test", goal=None, credential_id=None)

    sections = engine._extract_key_sections({"forms": [{"id": "contact", "fields": ["email", "message"]}]})

    assert [i["name"] for i in sections[0]["inputs"]] == ["email", "message"]


def test_missions_built_from_saved_flows_are_json_serialisable():
    mission = DiscoveredMission(id="m", name="n", title="n", description="d", objective="o", flow_id=uuid.uuid4())

    assert json.loads(json.dumps(mission.model_dump()))["flow_id"] == str(mission.flow_id)
