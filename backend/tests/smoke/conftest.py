"""Smoke journeys start with a clean slate of rate limits."""

import pytest
import redis

from app.config.settings import settings
from app.modules.auth import rate_limiter


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Every test calls from the same address, so the ones before share its limit."""
    rate_limiter._memory_rate_limits.clear()
    try:
        client = redis.from_url(settings.REDIS_URL, socket_connect_timeout=1)
        for key in client.scan_iter("ratelimit:*"):
            client.delete(key)
        client.close()
    except redis.RedisError:
        pass  # Without Redis the limiter uses the memory cleared above.
