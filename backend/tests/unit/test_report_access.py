"""Evidence snapshots and report comparisons are not readable across tenants."""

import uuid

import jwt
import pytest
from httpx import ASGITransport, AsyncClient

from app.api import get_session
from app.main import app
from app.modules.auth.dependencies import _get_jwt_secret
from app.modules.executions.evidence_model import Evidence
from app.modules.executions.models import Execution, ExecutionStatus
from app.modules.flows.models import Flow
from app.modules.projects.models import Project
from app.modules.users.models import User


def _auth(user: User) -> dict[str, str]:
    token = jwt.encode(
        {"sub": str(user.id), "aud": "authenticated", "exp": 9999999999, "email": user.email, "iss": "kova"},
        _get_jwt_secret(),
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_dom_snapshot_is_owner_only_and_never_rendered(db_session, monkeypatch):
    from app.config.settings import settings

    owner = User(id=uuid.uuid4(), email="owner@example.com", name="owner")
    stranger = User(id=uuid.uuid4(), email="stranger@example.com", name="stranger")
    project = Project(id=uuid.uuid4(), user_id=owner.id, name="p", base_url="https://example.com")
    flow = Flow(id=uuid.uuid4(), project_id=project.id, name="f", steps=[])
    execution = Execution(id=uuid.uuid4(), flow_id=flow.id, status=ExecutionStatus.COMPLETED.value)
    evidence = Evidence(
        id=uuid.uuid4(),
        execution_id=execution.id,
        type="ARTIFACT",
        title="snapshot",
        dom_snapshot="<script>alert(1)</script>",
    )
    for row in (owner, stranger, project, flow, execution, evidence):
        db_session.add(row)
        await db_session.flush()
    await db_session.commit()

    async def override_get_session():
        yield db_session

    app.dependency_overrides[get_session] = override_get_session
    monkeypatch.setattr(settings, "ALLOW_DEV_AUTH", False)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            url = f"/api/v1/evidence/{evidence.id}/dom"
            anonymous = await client.get(url)
            forged = await client.get(f"{url}?validation_id={uuid.uuid4()}&signature=9999999999.bad")
            other = await client.get(url, headers=_auth(stranger))
            own = await client.get(url, headers=_auth(owner))
    finally:
        app.dependency_overrides.pop(get_session, None)

    assert (anonymous.status_code, forged.status_code, other.status_code) == (401, 401, 404)
    assert own.status_code == 200
    assert own.headers["content-type"].startswith("text/plain")
