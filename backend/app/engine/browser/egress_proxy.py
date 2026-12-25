"""A local forward proxy that applies the egress policy to every connection.

Playwright's request routing only sees the first URL of a redirect chain, so a
public page could bounce the browser to an internal address. Every connection
Chromium makes goes through here instead, and each one is checked and dialled
by the address that passed the check.
"""

import asyncio
import logging
from urllib.parse import urlsplit, urlunsplit

from app.engine.browser.egress import evaluate_url

logger = logging.getLogger(__name__)

_MAX_HEAD_BYTES = 64 * 1024
_BLOCKED = b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"
_UNREACHABLE = b"HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"


class EgressProxy:
    def __init__(self):
        self._server: asyncio.base_events.Server | None = None
        self._tasks: set[asyncio.Task] = set()

    async def start(self) -> str:
        """Listen on a free loopback port and return the proxy address."""
        self._server = await asyncio.start_server(self._accept, "127.0.0.1", 0, limit=_MAX_HEAD_BYTES)
        return f"http://127.0.0.1:{self._server.sockets[0].getsockname()[1]}"

    async def close(self) -> None:
        if self._server:
            self._server.close()
            self._server = None
        for task in list(self._tasks):
            task.cancel()

    async def _accept(self, reader, writer) -> None:
        task = asyncio.current_task()
        self._tasks.add(task)
        try:
            await self._handle(reader, writer)
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, ConnectionError, ValueError, OSError) as error:
            logger.debug("Proxy connection ended: %s", error)
        finally:
            self._tasks.discard(task)
            writer.close()

    async def _handle(self, reader, writer) -> None:
        head = (await reader.readuntil(b"\r\n\r\n")).decode("latin-1")
        request_line, *headers = head.rstrip("\r\n").split("\r\n")
        method, target, version = request_line.split(" ", 2)

        if method == "CONNECT":
            url = urlsplit(f"//{target}")
            port = url.port or 443
        else:
            url = urlsplit(target)
            port = url.port or 80
            if url.scheme != "http":
                raise ValueError("Only http is proxied without CONNECT")
        host = url.hostname or ""
        authority = f"[{host}]" if ":" in host else host
        scheme = "https" if port == 443 else "http"
        verdict = await asyncio.to_thread(evaluate_url, f"{scheme}://{authority}:{port}/")
        if not verdict.safe:
            logger.warning("SSRF: Refusing browser connection to an unsafe destination")
            writer.write(_BLOCKED)
            await writer.drain()
            return

        try:
            upstream_reader, upstream_writer = await asyncio.wait_for(
                asyncio.open_connection(verdict.address or host, port), timeout=30
            )
        except (OSError, asyncio.TimeoutError):
            writer.write(_UNREACHABLE)
            await writer.drain()
            return

        try:
            if method == "CONNECT":
                writer.write(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                await writer.drain()
            else:
                path = urlunsplit(("", "", url.path or "/", url.query, ""))
                # One request per connection, so a reused socket can never
                # carry a request for a host that was not checked.
                kept = [h for h in headers if not h.lower().startswith(("connection:", "proxy-connection:"))]
                forwarded = "\r\n".join([f"{method} {path} {version}", *kept, "Connection: close"])
                upstream_writer.write(f"{forwarded}\r\n\r\n".encode("latin-1"))
            await _relay(reader, writer, upstream_reader, upstream_writer)
        finally:
            upstream_writer.close()


async def _copy(reader, writer) -> None:
    while data := await reader.read(65536):
        writer.write(data)
        await writer.drain()


async def _relay(reader, writer, upstream_reader, upstream_writer) -> None:
    """Pass bytes both ways until the server or the browser hangs up."""
    tasks = [
        asyncio.create_task(_copy(reader, upstream_writer)),
        asyncio.create_task(_copy(upstream_reader, writer)),
    ]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
