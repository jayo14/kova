"""The checkup finds real faults in a real browser and invents none."""

import threading
from http.server import ThreadingHTTPServer

import pytest

from app.config.settings import settings
from app.engine.checkup.engine import Checkup
from tests.fixtures.broken_shop_server import HEAD, H

TOKEN = "owner-token"


@pytest.fixture
def shop(monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST", True)
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST_TARGETS", "", raising=False)
    server = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()
    HEAD["tag"] = ""


def _add_tag(token=TOKEN):
    HEAD["tag"] = f'<meta name="kova-verification" content="{token}">'


async def _statuses(url, **options):
    return {result.key: result.status for result in await Checkup(url, **options).run()}


@pytest.mark.asyncio
@pytest.mark.parametrize("tag", [None, "someone-elses-token"])
async def test_no_form_is_sent_until_the_app_is_proven_yours(shop, tag):
    if tag:
        _add_tag(tag)
    login = {"email": "owner@example.com", "password": "right-pass"}

    results = await Checkup(shop, owner_token=TOKEN, allow_test_data=True, login=login).run()

    assert {r.key: (r.status, r.needs) for r in results if r.key in ("signup", "login", "contact")} == {
        key: ("needs_help", "ownership") for key in ("signup", "login", "contact")
    }


@pytest.mark.asyncio
async def test_an_owner_is_still_asked_before_data_is_created(shop):
    _add_tag()

    assert await _statuses(shop, owner_token=TOKEN) == {
        "home": "works", "links": "broken",
        "signup": "needs_help", "login": "needs_help", "contact": "needs_help",
    }


@pytest.mark.asyncio
async def test_with_proof_and_permission_the_broken_forms_are_found(shop):
    _add_tag()
    login = {"email": "owner@example.com", "password": "right-pass"}

    assert await _statuses(shop, owner_token=TOKEN, allow_test_data=True, login=login) == {
        "home": "works", "links": "broken",
        "signup": "broken", "login": "works", "contact": "broken",
    }
