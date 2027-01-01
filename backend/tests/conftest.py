import os

# The suite has to give the same answer on every machine, so nothing it depends on
# is taken from the shell it was started in. This runs before any app.* import.
import socket

# One Redis database per parallel worker, so their rate limits and queues do not mix.
_worker = int(os.environ.get("PYTEST_XDIST_WORKER", "gw0")[2:] or 0)

os.environ.update(
    ENVIRONMENT="test",
    DEBUG="true",
    DATABASE_URL="sqlite+aiosqlite:///:memory:",
    REDIS_URL=f"redis://localhost:6379/{_worker % 8 + 2}",
    CELERY_BROKER_URL=f"redis://localhost:6379/{_worker % 8 + 2}",
    JWT_SECRET_KEY="test-only-jwt-secret-not-used-anywhere-else",
    CREDENTIAL_ENCRYPTION_KEY="dGVzdC1rZXktdGhhdC1pcy0zMi1ieXRlcy1sb25nISE=",
    # Fixture apps are served on loopback, which the egress policy denies by default.
    ALLOW_LOCALHOST="true",
    ALLOW_DEV_AUTH="true",
)
# No real service is ever called: no AI, mail, storage or payments.
for name in list(os.environ):
    if name.startswith(("AI_", "OPENAI", "GEMINI", "GROQ", "OPENROUTER", "NVIDIA", "AWS_", "STRIPE", "SENTRY", "RUMPTYCLOUD", "OIDC_")):
        del os.environ[name]

_connect = socket.socket.connect


def _local_only(self, address):
    """Fail loudly if a test reaches for the internet."""
    host = address[0] if isinstance(address, tuple) else "localhost"
    if host not in ("localhost", "::1", "0.0.0.0") and not host.startswith("127."):
        raise OSError(f"tests may not connect to {host}")
    return _connect(self, address)


socket.socket.connect = _local_only

_getaddrinfo = socket.getaddrinfo


def _public_names_resolve(host, port, *args, **kwargs):
    """Made-up web addresses get a public address without asking a DNS server."""
    name = (host.decode() if isinstance(host, bytes) else str(host or "")).rstrip(".")
    top = name.rsplit(".", 1)[-1]
    if "." in name and top.isalpha() and top not in ("invalid", "internal", "local"):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port or 0))]
    return _getaddrinfo(host, port, *args, **kwargs)


socket.getaddrinfo = _public_names_resolve

import pytest
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.infrastructure.database.base import Base
import app.modules.users.models  # noqa: F401
import app.modules.projects.models  # noqa: F401
import app.modules.credentials.models  # noqa: F401
import app.modules.flows.models  # noqa: F401
import app.modules.executions.models  # noqa: F401
import app.modules.executions.event_model  # noqa: F401
import app.modules.exploration.models  # noqa: F401
import app.modules.auth.models  # noqa: F401
import app.modules.organizations.models  # noqa: F401
import app.modules.product_graph.models  # noqa: F401
import app.modules.executions.evidence_model  # noqa: F401
import app.modules.validation.models  # noqa: F401
import app.modules.suites.models  # noqa: F401


@pytest.fixture
async def db_engine():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")

    @event.listens_for(engine.sync_engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture
async def db_session(db_engine):
    session_factory = async_sessionmaker(
        db_engine, class_=AsyncSession, expire_on_commit=False
    )
    async with session_factory() as session:
        yield session


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Every test calls from the same address, so without this they share its limits."""
    import redis

    from app.config.settings import settings
    from app.modules.auth import rate_limiter

    rate_limiter._memory_rate_limits.clear()
    client = redis.from_url(settings.REDIS_URL, socket_connect_timeout=1)
    try:
        for key in client.scan_iter("ratelimit:*", count=1000):
            client.delete(key)
    except redis.RedisError:
        pass  # Without Redis the limiter uses the memory cleared above.
    finally:
        client.close()
