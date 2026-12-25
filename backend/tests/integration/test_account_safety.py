"""A borrowed session, a guessed email or a stray URL must not be enough."""

import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.api.routes.auth import create_access_token, hash_password
from app.api.routes.ci import _require_allowed_target
from app.infrastructure.database.session import get_session
from app.main import app
from app.modules.credentials.models import Credential
from app.modules.email.service import EmailService, email_service
from app.modules.projects.models import Project
from app.modules.users.models import User


@pytest.fixture
async def client(db_session):
    async def override():
        yield db_session

    app.dependency_overrides[get_session] = override
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
        yield http
    app.dependency_overrides.pop(get_session, None)


async def _user(db, password="original-password-1"):
    user = User(email=f"{uuid.uuid4().hex}@example.com",
                password_hash=hash_password(password) if password else None)
    db.add(user)
    await db.commit()
    return user, {"Authorization": f"Bearer {create_access_token(user)}"}


@pytest.mark.asyncio
async def test_password_and_email_changes_need_the_current_password(client, db_session):
    _, auth = await _user(db_session)

    password = await client.post("/api/v1/auth/change-password", headers=auth,
                                 json={"new_password": "another-password-2"})
    email = await client.patch("/api/v1/auth/me", headers=auth, json={"email": "new@example.com"})

    assert (password.status_code, email.status_code) == (400, 400)


@pytest.mark.asyncio
async def test_profile_edits_are_saved(client, db_session):
    user, auth = await _user(db_session)

    response = await client.patch(
        "/api/v1/auth/me", headers=auth,
        json={"name": "Ada", "email": "ada@example.com", "current_password": "original-password-1"},
    )

    assert response.status_code == 200, response.text
    await db_session.refresh(user)
    assert (user.name, user.email) == ("Ada", "ada@example.com")


@pytest.mark.asyncio
async def test_an_invited_person_finishes_signing_up_through_their_inbox(client, db_session, monkeypatch):
    sent: list[str] = []
    monkeypatch.setattr(EmailService, "is_configured", property(lambda self: True))
    monkeypatch.setattr(email_service, "send_email", lambda to, *args: sent.append(to))
    invited, _ = await _user(db_session, password=None)

    response = await client.post("/api/v1/auth/register",
                                 json={"email": invited.email, "password": "chosen-by-anyone-1"})

    assert response.status_code == 400
    assert sent == [invited.email]
    await db_session.refresh(invited)
    assert invited.password_hash is None


@pytest.mark.asyncio
async def test_saved_logins_only_go_to_allowed_hosts(db_session):
    user, _ = await _user(db_session)
    project = Project(user_id=user.id, name="p", base_url="https://app.example.com",
                      env_config={"allowed_hosts": ["*.preview.example.com"]})
    db_session.add(project)
    await db_session.flush()
    await _require_allowed_target(db_session, project, "https://anywhere.test")

    db_session.add(Credential(project_id=project.id, name="c", email="a@b.co", password="x"))
    await db_session.flush()

    await _require_allowed_target(db_session, project, "https://pr-1.preview.example.com/x")
    with pytest.raises(Exception, match="not an allowed address"):
        await _require_allowed_target(db_session, project, "https://anywhere.test")
