"""A public page must not be able to bounce the browser somewhere private."""

import asyncio
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app.config.settings import settings
from app.engine.browser.session import BrowserSession


def _serve(handler):
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class _Quiet(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body=b"", **headers):
        self.send_response(status)
        self.send_header("content-type", "text/html")
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)


@pytest.mark.asyncio
async def test_redirects_to_blocked_addresses_never_arrive(monkeypatch):
    hits: list[str] = []

    class Private(_Quiet):
        def do_GET(self):
            hits.append(self.path)
            self.reply(200, b"SECRET")

    private = _serve(Private)

    class Public(_Quiet):
        def do_GET(self):
            if self.path == "/away":
                self.reply(302, location=f"http://127.0.0.1:{private.server_port}/x")
            else:
                self.reply(200, b"<h1>public</h1><iframe src='/away'></iframe><script>fetch('/away')</script>")

    public = _serve(Public)
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST", True)
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST_TARGETS", f"127.0.0.1:{public.server_port}", raising=False)
    browser = BrowserSession(headless=True)
    await browser.start()
    try:
        await browser.page.goto(f"http://127.0.0.1:{public.server_port}/")
        assert "public" in await browser.page.content()
        await asyncio.sleep(1)
        await browser.page.goto(f"http://127.0.0.1:{public.server_port}/away")
        assert "SECRET" not in await browser.page.content()
        assert hits == []
    finally:
        await browser.close()
        public.shutdown()
        private.shutdown()
