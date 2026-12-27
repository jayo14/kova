"""Kova signs itself up to someone's app only when they have said it may."""

from app.engine.exploration.agent.auth_evaluator import AuthOption, AuthStrategyEvaluator, AuthSurfaceAnalysis
from app.engine.exploration.agent.understanding import ApplicationUnderstanding
from app.engine.safety.destructive_guard import may_create_test_accounts
from app.modules.projects.schemas import SafetyRestrictions


def test_off_unless_the_owner_turns_it_on():
    assert not may_create_test_accounts(SafetyRestrictions())
    assert not may_create_test_accounts({})
    assert not may_create_test_accounts(None)
    assert may_create_test_accounts({"test_accounts_allowed": True})


def test_the_exploring_agent_does_not_register_without_permission():
    analysis = AuthSurfaceAnalysis(
        options=[AuthOption(method_type="self_registration", label="Sign up")], has_registration_form=True,
    )
    understanding = ApplicationUnderstanding()

    refused, _ = AuthStrategyEvaluator.select_strategy(analysis, None, understanding)
    allowed, _ = AuthStrategyEvaluator.select_strategy(analysis, None, understanding, may_register=True)

    assert refused is None
    assert allowed.method_type == "self_registration"
