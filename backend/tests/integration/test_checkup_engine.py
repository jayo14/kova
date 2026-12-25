"""The checkup finds real faults in a real browser and invents none."""

import threading
from http.server import ThreadingHTTPServer

import pytest

from app.config.settings import settings
from app.engine.checkup.engine import Checkup
from tests.fixtures.broken_shop_server import H


@pytest.fixture
def shop(monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST", True)
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST_TARGETS", "", raising=False)
    server = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


async def _statuses(url, **options):
    return {result.key: result.status for result in await Checkup(url, **options).run()}


@pytest.mark.asyncio
async def test_nothing_is_submitted_without_permission(shop):
    assert await _statuses(shop) == {
        "home": "works", "links": "broken",
        "signup": "needs_help", "login": "needs_help", "contact": "needs_help",
    }


@pytest.mark.asyncio
async def test_with_permission_the_broken_forms_are_found(shop):
    login = {"email": "owner@example.com", "password": "right-pass"}

    assert await _statuses(shop, allow_test_data=True, login=login) == {
        "home": "works", "links": "broken",
        "signup": "broken", "login": "works", "contact": "broken",
    }
