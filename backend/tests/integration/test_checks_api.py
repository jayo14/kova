"""Paste a link, see results, keep watching: the new user's whole path."""

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config.settings import settings
from app.engine.checkup.report import CheckResult
from app.infrastructure.database.session import get_session
from app.main import app
from app.modules.checks import service
from app.modules.checks.models import Checkup


@pytest.fixture(autouse=True)
def no_queue(monkeypatch):
    queued: list[uuid.UUID] = []
    monkeypatch.setattr(service, "enqueue", queued.append)
    # No DNS in tests: treat named hosts as public and keep the real rules for addresses.
    real = service.evaluate_url
    monkeypatch.setattr(
        service, "evaluate_url",
        lambda url: SimpleNamespace(safe=True) if "example." in url else real(url),
    )
    monkeypatch.setattr(settings, "ALLOW_DEV_AUTH", False)
    monkeypatch.setattr(settings, "JWT_SECRET_KEY", "test-secret-key-that-is-long-enough-1234")
    monkeypatch.setattr(settings, "CHECKS_PER_IP_PER_HOUR", 1000)
    return queued


@pytest.fixture
async def client(db_engine):
    factory = async_sessionmaker(db_engine, class_=AsyncSession, expire_on_commit=False)

    async def override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_session] = override
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
        yield http
    app.dependency_overrides.pop(get_session, None)


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


async def _start(client, url="example.com", headers=None):
    return await client.post("/api/v1/checks", json={"url": url}, headers=headers or {})


@pytest.mark.asyncio
async def test_a_visitor_can_check_an_app_without_signing_up(client, no_queue):
    response = await _start(client)

    assert response.status_code == 201, response.text
    body = response.json()
    view = await client.get(f"/api/v1/checks/{body['checkup_id']}", headers=_auth(body["access_token"]))
    assert view.json()["url"] == "https://example.com"
    assert view.json()["is_guest"] is True
    assert len(no_queue) == 1


@pytest.mark.asyncio
async def test_private_addresses_are_refused_in_plain_words(client):
    response = await _start(client, "http://10.0.0.1/")

    assert response.status_code == 400
    assert "public link" in response.json()["detail"]


@pytest.mark.asyncio
async def test_guests_cannot_use_the_rest_of_the_api(client):
    token = (await _start(client)).json()["access_token"]

    assert (await client.get("/api/v1/projects/", headers=_auth(token))).status_code == 403


@pytest.mark.asyncio
async def test_one_visitor_cannot_read_anothers_results(client):
    first = (await _start(client)).json()
    second = (await _start(client)).json()

    response = await client.get(f"/api/v1/checks/{first['checkup_id']}", headers=_auth(second["access_token"]))

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_daily_checks_need_an_email_and_keep_the_app(client):
    body = (await _start(client)).json()
    guest = _auth(body["access_token"])
    daily = f"/api/v1/checks/apps/{body['app_id']}/daily"
    assert (await client.post(daily, json={"enabled": True}, headers=guest)).status_code == 403

    email = f"owner-{uuid.uuid4().hex}@example.com"
    kept = await client.post("/api/v1/checks/keep", json={"email": email, "password": "long-enough-1"}, headers=guest)
    assert kept.status_code == 200, kept.text
    owner = _auth(kept.json()["access_token"])

    assert (await client.post(daily, json={"enabled": True}, headers=owner)).status_code == 200
    apps = (await client.get("/api/v1/checks/apps", headers=owner)).json()["apps"]
    assert [a["daily"] for a in apps] == [True]


@pytest.mark.asyncio
async def test_the_free_plan_watches_one_app(client):
    token = (await _start(client)).json()["access_token"]

    response = await _start(client, "example.org", headers=_auth(token))

    assert response.status_code == 402


@pytest.mark.asyncio
async def test_a_queued_checkup_saves_results_and_screenshots(client, db_engine, monkeypatch, no_queue):
    class Proven:
        def __init__(self, url, **options):
            self.options = options

        async def run(self):
            await self.options["on_progress"]("Your app loads", "https://example.com", b"frame")
            await self.options["on_result"](
                CheckResult("home", "Your app loads", "works", "Opens."), b"shot"
            )

    monkeypatch.setattr(service, "CheckupRun", Proven)
    body = (await _start(client)).json()

    await service.run(async_sessionmaker(db_engine, expire_on_commit=False), no_queue[0])

    view = (await client.get(f"/api/v1/checks/{body['checkup_id']}", headers=_auth(body["access_token"]))).json()
    assert view["status"] == "done"
    assert view["live_frame"] is None
    assert view["results"][0]["status"] == "works"
    assert view["results"][0]["screenshot"]


@pytest.mark.asyncio
async def test_my_apps_gives_up_on_a_check_whose_worker_died(client, db_engine):
    started = (await _start(client)).json()
    headers = _auth(started["access_token"])
    async with async_sessionmaker(db_engine)() as db:
        checkup = await db.get(Checkup, uuid.UUID(started["checkup_id"]))
        checkup.status = "running"
        checkup.created_at = datetime.now(timezone.utc) - service.STALE_AFTER * 2
        await db.commit()

    app_row = (await client.get("/api/v1/checks/apps", headers=headers)).json()["apps"][0]

    assert app_row["checkup_status"] == "failed"


@pytest.mark.asyncio
async def test_deleting_an_account_removes_its_apps_and_results(client, db_engine):
    started = (await _start(client)).json()
    kept = await client.post(
        "/api/v1/checks/keep", headers=_auth(started["access_token"]),
        json={"email": "leaving@example.com", "password": "a-long-password"},
    )

    response = await client.delete("/api/v1/auth/me", headers=_auth(kept.json()["access_token"]))

    assert response.status_code == 200, response.text
    async with async_sessionmaker(db_engine)() as db:
        assert await db.get(Checkup, uuid.UUID(started["checkup_id"])) is None
