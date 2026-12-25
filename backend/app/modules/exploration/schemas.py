import re
import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, field_serializer


from typing import Any


from app.modules.exploration.capabilities import (
    CapabilityInput,
    CapabilityVerification,
    DiscoveredCapability,
)


class DiscoveredMission(BaseModel):
    id: str = Field(default_factory=lambda: f"mission-{uuid.uuid4().hex[:8]}")
    flow_id: uuid.UUID | str | None = None
    name: str
    title: str | None = None
    description: str | None = None
    objective: str
    persona: str | None = None
    category: str | None = None  # auth, feature, content, navigation
    journey: list[str] = Field(default_factory=list)
    steps: list[Any] = Field(default_factory=list)
    successCondition: str | dict | None = None
    confidence: float | None = None
    recommended: bool = False
    route_analysis: dict | None = None  # {path, accessible, status, elements_count}
    estimated_time_seconds: int | None = None
    expectation_source: str = "unspecified"
    persona_evidence: str | None = None
    review_required: bool = True
    discovery_evidence: list[dict] = Field(default_factory=list)
    user_goal: str | None = None
    expected_outcome: str | None = None
    prerequisites: list[str] = Field(default_factory=list)
    verification_methods: list[dict] = Field(default_factory=list)
    ranking_rationale: str | None = None
    classification: str = "functional"  # functional, setup, navigation
    kind: str = "feature_test"  # control_exploration, navigation_test, feature_test, end_to_end_journey
    discovery_status: str = "discovered"  # observed, inferred, partially_explored, verified
    validation_status: str = "eligible"  # eligible, blocked_by_prerequisites, rejected_by_quality_gate, inferred_review_required
    runnable: bool = True
    provenance: dict | None = None  # {observed_controls, observed_routes, inferred_expectations, preconditions, unmet_preconditions}
    rejection_reasons: list[str] = Field(default_factory=list)
    capability_id: str | None = None
    control_hints: list[str] = Field(default_factory=list, description="Observed control labels the executor resolves at run time.")
    is_core: bool = False
    repaired: bool = False

    model_config = ConfigDict(from_attributes=True)

    @field_serializer("flow_id")
    def _flow_id_as_text(self, value: uuid.UUID | str | None) -> str | None:
        # Missions are stored and streamed as JSON, which has no UUID type.
        return None if value is None else str(value)


class DiscoveryItem(BaseModel):
    label: str
    description: str | None = None


class AgentQuestionOption(BaseModel):
    id: str
    label: str
    description: str | None = None
    icon: str | None = None


class AgentQuestion(BaseModel):
    id: str
    title: str
    description: str | None = None
    type: str = "role"
    options: list[AgentQuestionOption] = Field(default_factory=list)


class CredentialRequest(BaseModel):
    type: str = "login"
    reason: str


class ExplorationCreate(BaseModel):
    url: str = Field(min_length=1, pattern=r"^https?://.+")
    goal: str | None = None

    @field_validator("url", mode="before")
    @classmethod
    def normalize_url(cls, v: Any) -> Any:
        if isinstance(v, str):
            v = v.strip()
            if v and not re.match(r"^https?://", v, re.IGNORECASE):
                if re.match(r"^(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/.*)?$", v, re.IGNORECASE):
                    return f"http://{v}"
                return f"https://{v}"
        return v


class ExplorationCredentialSubmit(BaseModel):
    email: str | None = None
    password: str | None = None
    credential_id: uuid.UUID | None = None
    save: bool = False


class ExplorationCreateAccount(BaseModel):
    email: str | None = None
    password: str | None = None


class ExplorationAnswerSubmit(BaseModel):
    question_id: str
    answer: str


class ExplorationRead(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    project_id: uuid.UUID | None = None
    url: str
    goal: str | None = None
    status: str
    selected_role: str | None = None
    discoveries: list[dict] | None = Field(default_factory=list)
    candidate_missions: list[dict] | None = Field(default_factory=list)
    question: dict | None = None
    credential_request: dict | None = None
    error_message: str | None = None
    queue_info: dict | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class ExplorationEventRead(BaseModel):
    id: uuid.UUID
    exploration_id: uuid.UUID
    event_type: str
    payload: dict
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExplorationCancelResponse(BaseModel):
    id: uuid.UUID
    status: str
    message: str


class PromoteMissionRequest(BaseModel):
    project_id: uuid.UUID | None = None
    activate_immediately: bool = False
    name: str | None = None
