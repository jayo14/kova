"""Kova fetches addresses that strangers give it, so where those lead matters."""

import threading
import uuid
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app.config.settings import settings
from app.engine.exploration.explorer import ExplorationEngine
from app.infrastructure.database.session import _create_engine


@contextmanager
def serve(location: str | None = None):
    """A server that redirects to `location`, or answers 200; yields its port and what it was asked."""
    seen: list[str] = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            seen.append(self.path)
            self.send_response(302 if location else 200)
            if location:
                self.send_header("Location", location)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<h1>internal secrets</h1>")

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield server.server_port, seen
    finally:
        server.shutdown()


@pytest.mark.asyncio
async def test_warming_up_a_site_does_not_follow_it_somewhere_private(monkeypatch):
    with serve() as (private_port, private_requests):
        with serve(f"http://127.0.0.1:{private_port}/admin") as (public_port, _):
            # Only the first server may be reached; the second stands in for an internal one.
            monkeypatch.setattr(settings, "ALLOW_LOCALHOST_TARGETS", f"127.0.0.1:{public_port}")
            url = f"http://127.0.0.1:{public_port}/"

            result = await ExplorationEngine(uuid.uuid4(), url)._warmup_preflight(url)

    assert private_requests == []
    assert result["success"] is False


def test_a_bad_database_address_stops_start_up_instead_of_using_another():
    with pytest.raises(Exception):
        _create_engine("not a database address")
