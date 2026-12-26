"""Nobody without a login gets in, and nobody gets at someone else's things.

Every route is taken from the API's own description, so a route added later is
covered without anyone remembering to add it here.
"""

import uuid

import pytest

from app.infrastructure.database.session import engine
from app.main import app
from tests.security.conftest import API

# The only things anyone may call without signing in, and why.
PUBLIC = {
    ("POST", "/auth/register"),
    ("POST", "/auth/login"),
    ("POST", "/auth/reset-password"),
    ("POST", "/auth/reset-password/confirm"),
    ("POST", "/checks"),  # paste a link with no account
    ("POST", "/checks/waitlist"),
    ("POST", "/billing/webhook"),  # signed by Stripe
    ("POST", "/integrations/github/webhook"),  # signed by the repository's secret
    ("POST", "/integrations/gitlab/webhook"),
    ("GET", "/health"),
    ("GET", "/health/ready"),
}

ROUTES = sorted(
    (method.upper(), path[len(API):].rstrip("/") or "/")
    for path, operations in app.openapi()["paths"].items()
    if path.startswith(API)
    for method in operations
)
FULL_PATHS = {(m.upper(), p[len(API):].rstrip("/") or "/"): p for p, ops in app.openapi()["paths"].items()
              if p.startswith(API) for m in ops}


def url_for(method: str, path: str, ids: dict) -> str:
    full = FULL_PATHS[(method, path)]
    for name, value in ids.items():
        full = full.replace("{" + name + "}", str(value))
    return full


def blank_ids() -> dict:
    names = ("org_id", "user_id", "project_id", "flow_id", "credential_id", "execution_id", "evidence_id",
             "validation_id", "validation_run_id", "suite_id", "run_id", "integration_id", "session_id",
             "mission_id", "checkup_id", "id")
    return {**{name: uuid.uuid4() for name in names}, "key": "shot.png", "action": "back"}


@pytest.mark.asyncio
@pytest.mark.parametrize("method, path", [r for r in ROUTES if r not in PUBLIC], ids=lambda v: str(v))
async def test_route_refuses_a_caller_with_no_login(client, method, path):
    res = await client.request(method, url_for(method, path, blank_ids()), json={})

    assert res.status_code in (401, 403), f"{res.status_code}: {res.text[:200]}"


@pytest.mark.asyncio
@pytest.mark.parametrize("method, path", ROUTES, ids=lambda v: str(v))
async def test_route_never_crashes_on_nonsense(client, alice, method, path):
    ids = {name: "%00'\";--<x>" for name in blank_ids()}
    for headers in ({}, alice["headers"]):
        for body in (b"", b"[]", b'{"url": {"a": 1}}', b"\xff\xfe"):
            res = await client.request(
                method, url_for(method, path, ids), content=body,
                headers={**headers, "Content-Type": "application/json"},
            )
            assert res.status_code < 500 or res.status_code in (501, 503), f"{body!r}: {res.text[:300]}"


@pytest.mark.asyncio
async def test_readiness_does_not_tell_strangers_about_the_infrastructure(client, monkeypatch):
    def refuse(*args, **kwargs):
        raise OSError("could not connect to db-internal.corp:5432 as user kova_admin")

    monkeypatch.setattr(type(engine), "connect", refuse)

    res = await client.get("/health/ready")

    assert res.status_code == 503
    assert "db-internal" not in res.text and "kova_admin" not in res.text
