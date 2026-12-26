"""Kova opens checkout for the owner, and never presses anything that pays."""

import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app.config.settings import settings
from app.engine.checkup.engine import Checkup
from app.engine.checkup.payment import opens_checkout

TOKEN = "owner-token"
CARD_FORM = "<input autocomplete=cc-number><button onclick=\"fetch('/charge',{method:'POST'})\">Pay $9</button>"


class Shop(BaseHTTPRequestHandler):
    checkout = 200
    posts: list[str] = []

    def log_message(self, *args):
        pass

    def send(self, code, body, head=""):
        self.send_response(code)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(f"<!doctype html>{head}<title>Shop</title><h1>Shop</h1>{body}".encode())

    def do_GET(self):
        tag = f'<meta name="kova-verification" content="{TOKEN}">'
        buy = "<button onclick=\"fetch('/buy',{method:'POST'}).then(r=>{if(r.ok)location='/checkout'})\">Buy now</button>"
        body = CARD_FORM if self.path == "/checkout" else f"<p>Bread, weekly.</p>{buy}"
        self.send(200, body, head=tag)

    def do_POST(self):
        self.posts.append(self.path)
        self.send(type(self).checkout, "ok")


@pytest.fixture
def shop(monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST", True)
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST_TARGETS", "", raising=False)
    Shop.checkout, Shop.posts = 200, []
    server = ThreadingHTTPServer(("127.0.0.1", 0), Shop)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


async def _payment(url, **options):
    return next(r for r in await Checkup(url, **options).run() if r.key == "payment")


@pytest.mark.asyncio
@pytest.mark.parametrize("options, needs", [
    ({}, "ownership"),
    ({"owner_token": TOKEN}, "permission"),
])
async def test_the_buy_button_is_left_alone_until_allowed(shop, options, needs):
    result = await _payment(shop, **options)

    assert (result.status, result.needs, Shop.posts) == ("needs_help", needs, [])


@pytest.mark.asyncio
async def test_checkout_that_opens_works_and_nothing_is_paid(shop):
    result = await _payment(shop, owner_token=TOKEN, allow_test_data=True)

    assert result.status == "works"
    assert Shop.posts == ["/buy"]


@pytest.mark.asyncio
async def test_checkout_that_fails_is_broken_with_a_fix_prompt(shop):
    Shop.checkout = 500

    result = await _payment(shop, owner_token=TOKEN, allow_test_data=True)

    assert result.status == "broken"
    assert "Buy now" in result.fix_prompt
    assert "/charge" not in Shop.posts


@pytest.mark.parametrize("text, opener", [
    ("Buy now", True), ("Checkout", True), ("Upgrade to Pro", True), ("Get Pro", True),
    ("Choose the Team plan", True), ("Pay $9", False), ("Place order", False),
    ("Confirm and buy", False), ("Buy and pay", False), ("Cancel subscription", False),
    ("Get started", False), ("Subscribe", False),
])
def test_only_buttons_that_open_checkout_are_pressed(text, opener):
    assert opens_checkout(text) is opener
