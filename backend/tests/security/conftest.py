"""A running API with two unrelated users, for tests of who may see and change what."""

import uuid
from unittest.mock import MagicMock

import pytest
from celery.app.task import Task
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.config.settings import settings
from app.infrastructure.database import session as database
from app.main import app

API = "/api/v1"


@pytest.fixture
def sessions(db_engine, monkeypatch):
    factory = async_sessionmaker(db_engine, expire_on_commit=False)

    # get_db looks the factory up each time, so this is all it takes.
    monkeypatch.setattr(database, "async_session_factory", factory)
    for module in ("app.api.routes.executions", "app.api.routes.exploration", "app.api.routes.runs",
                   "app.api.routes.viewport"):
        monkeypatch.setattr(f"{module}.async_session_factory", factory, raising=False)
    yield factory


@pytest.fixture
async def client(sessions, monkeypatch):
    # As it is deployed: no development sign-in, and nothing is really queued.
    monkeypatch.setattr(settings, "ALLOW_DEV_AUTH", False)
    monkeypatch.setattr(Task, "apply_async", lambda *args, **kwargs: MagicMock(id=str(uuid.uuid4())))
    monkeypatch.setattr(app.state, "rate_limit_override", 100_000, raising=False)
    # A crash must show up as the 500 a real client would get, not as a test error.
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        yield http


async def sign_up(client, name: str) -> dict:
    email = f"{name}-{uuid.uuid4().hex[:8]}@example.com"
    res = await client.post(f"{API}/auth/register", json={"email": email, "password": "Long-enough-pass-1"})
    assert res.status_code in (200, 201), res.text
    body = res.json()
    return {"email": email, "id": body["user"]["id"], "headers": {"Authorization": f"Bearer {body['access_token']}"}}


@pytest.fixture
async def alice(client):
    return await sign_up(client, "alice")


@pytest.fixture
async def mallory(client):
    return await sign_up(client, "mallory")
