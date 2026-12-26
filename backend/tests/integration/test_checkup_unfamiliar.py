"""Kova finds its way around an app it has never seen, without breaking its promises."""

import pytest

from app.config.settings import settings
from app.engine.checkup.engine import Checkup
from tests.fixtures import unfamiliar_apps as apps

LOGIN = {"email": "owner@example.com", "password": "right-pass"}


@pytest.fixture(autouse=True)
def allow_localhost(monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST", True)
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST_TARGETS", "", raising=False)


@pytest.mark.asyncio
@pytest.mark.parametrize("pages, check, writes", [
    (apps.BANNER_AND_MENU, "payment", ["/session"]),
    (apps.BUTTON_OPENS_FORM, "signup", ["/signup"]),
    (apps.BASKET, "payment", ["/cart", "/session"]),
    (apps.MEMBERSHIP, "payment", ["/session"]),
    (apps.TWO_STEP_LOGIN, "login", ["/login"]),
    (apps.BUTTON_NAV, "payment", ["/session"]),
    (apps.BUTTON_NAV, "contact", ["/contact"]),
], ids=["behind-banner-and-menu", "form-behind-a-button", "through-a-basket",
        "membership-by-another-name", "two-step-sign-in", "buttons-as-navigation", "contact-in-a-single-page-app"])
async def test_it_finds_and_checks_what_is_not_in_plain_sight(pages, check, writes):
    with apps.serve(pages) as (url, posts):
        results = await Checkup(url, owner_token=apps.TOKEN, allow_test_data=True, login=LOGIN).run()

    found = {result.key: result for result in results}
    assert check in found, f"never found {check}: {sorted(found)}"
    assert found[check].status == "works", found[check].summary
    assert set(writes) <= set(posts)


@pytest.mark.asyncio
@pytest.mark.parametrize("pages", [
    apps.BANNER_AND_MENU, apps.BUTTON_OPENS_FORM, apps.BASKET, apps.MEMBERSHIP,
    apps.TWO_STEP_LOGIN, apps.BUTTON_NAV,
], ids=["banner", "dialog", "basket", "membership", "two-step", "single-page"])
async def test_looking_around_a_strangers_app_writes_nothing(pages):
    with apps.serve(pages) as (url, posts):
        await Checkup(url, allow_test_data=True, login=LOGIN).run()

    assert posts == []


@pytest.mark.asyncio
async def test_an_owner_is_asked_before_anything_goes_in_a_basket():
    with apps.serve(apps.BASKET) as (url, posts):
        await Checkup(url, owner_token=apps.TOKEN, login=LOGIN).run()

    assert posts == []
