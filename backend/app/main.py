from contextlib import asynccontextmanager
import asyncio
import ssl

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import HTTPException
from sqlalchemy import text
from redis.asyncio import Redis

import sentry_sdk

from app.api.routes import (
    checks,
    auth,
    billing,
    ci,
    credentials,
    executions,
    exploration,
    flows,
    integrations,
    metrics,
    organizations,
    projects,
    runs,
    suites,
    usage,
    viewport,
)
from app.config.settings import settings
from app.infrastructure.database.session import engine
from app.modules.auth.rate_limiter import rate_limiter, token_bucket_key
from app.observability.logging import RequestIdMiddleware, configure_logging
from app.observability.metrics import PrometheusMiddleware
from app.observability.tracing import FastAPITracingMiddleware, configure_tracing

# Initialize structured logging and OpenTelemetry tracing
configure_logging()
configure_tracing()


def _sentry_before_send(event: dict, hint: dict) -> dict | None:
    # Ignore exceptions originating solely from one-off CLI evaluations (<string>) in development
    try:
        frames = (
            event.get("exception", {})
            .get("values", [{}])[0]
            .get("stacktrace", {})
            .get("frames", [])
        )
        if frames and len(frames) == 1 and frames[0].get("filename") == "<string>":
            return None
    except Exception:
        pass
    return event


import os

# Initialize Sentry SDK before FastAPI app initialization (skip in test runner or test environment)
if (
    settings.SENTRY_DSN
    and settings.ENVIRONMENT not in ("test", "testing")
    and not os.environ.get("PYTEST_CURRENT_TEST")
):
    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        send_default_pii=False,
        enable_logs=True,
        traces_sample_rate=settings.SENTRY_TRACES_SAMPLE_RATE,
        profile_session_sample_rate=settings.SENTRY_PROFILES_SAMPLE_RATE,
        profile_lifecycle="trace",
        environment=settings.ENVIRONMENT,
        before_send=_sentry_before_send,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.workers.recovery import recovery_loop
    from app.infrastructure.database.migrations import verify_database_schema
    from app.infrastructure.database.session import async_session_factory
    from app.core.redis_tls import verify_redis_tls_connectivity

    verify_redis_tls_connectivity()

    try:
        async with async_session_factory() as session:
            await verify_database_schema(session)
    except Exception as exc:
        logging.getLogger(__name__).warning("Database schema pre-check encountered an issue: %s", exc)

    recovery_task = asyncio.create_task(recovery_loop(), name="execution-recovery")
    try:
        yield
    finally:
        recovery_task.cancel()
        try:
            await recovery_task
        except asyncio.CancelledError:
            pass
        # Dispose engine pool on shutdown — prevents CancelledError on stale connections
        await engine.dispose()


app = FastAPI(
    title="Kova",
    description="Autonomous software-use and product-flow execution platform",
    version="0.1.0",
    debug=settings.DEBUG and not settings.is_production,
    lifespan=lifespan,
)

# Core Observability middlewares: Request ID, Tracing, and Prometheus Metrics
app.add_middleware(RequestIdMiddleware)
app.add_middleware(FastAPITracingMiddleware)
app.add_middleware(PrometheusMiddleware)

import logging
from fastapi.responses import JSONResponse
from fastapi import Request

logger = logging.getLogger(__name__)

import re

# Only listed origins may call the API with credentials. Vercel and RumptyCloud
# subdomains are open to anyone, so preview deployments must be added explicitly
# (CORS_ORIGINS) or matched by an owner-scoped CORS_ORIGIN_REGEX.
_DEV_ORIGIN_PATTERN = r"https?://(localhost|127\.0\.0\.1)(:\d+)?"
_cors_origin_regex = settings.CORS_ORIGIN_REGEX or (None if settings.is_production else _DEV_ORIGIN_PATTERN)


def _is_allowed_origin(origin: str | None) -> bool:
    if not origin:
        return False
    clean = origin.rstrip("/")
    if clean in [o.rstrip("/") for o in settings.cors_origins_list]:
        return True
    return bool(_cors_origin_regex and re.fullmatch(_cors_origin_regex, clean))


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=600,
)


def _cors_headers_for_request(request: Request) -> dict[str, str]:
    origin = request.headers.get("origin")
    if not origin:
        return {}
    if _is_allowed_origin(origin):
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        }
    return {}


from app.observability.redaction import redact

@app.middleware("http")
async def cors_exception_middleware(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        if isinstance(exc, HTTPException):
            headers = _cors_headers_for_request(request)
            if exc.headers:
                headers.update(exc.headers)
            return JSONResponse(
                status_code=exc.status_code,
                content={"detail": exc.detail},
                headers=headers,
            )
        exc_msg = "[hidden in production]" if settings.is_production else redact(str(exc))
        logger.exception("Unhandled server exception on %s %s: %s", request.method, request.url.path, exc_msg)
        headers = _cors_headers_for_request(request)
        error_code = "INTERNAL_SERVER_ERROR"
        detail = "An internal server error occurred."
        retry_hint = "Please retry your request."
        exc_str = str(exc).lower()
        if "redis" in exc_str or "connection closed by peer" in exc_str:
            error_code = "REDIS_UNAVAILABLE"
            detail = "Redis service is currently unreachable."
            retry_hint = "Retry after a few seconds or verify Redis connectivity."
        elif "celery" in exc_str or "broker" in exc_str or "queue" in exc_str:
            error_code = "QUEUE_UNAVAILABLE"
            detail = "Task queue is currently unavailable."
            retry_hint = "Wait a moment while the queue reconnects and retry."
        return JSONResponse(
            status_code=500,
            content={"error_code": error_code, "detail": detail, "retry_hint": retry_hint},
            headers=headers,
        )


@app.exception_handler(500)
async def server_error_handler(request: Request, exc: Exception):
    headers = _cors_headers_for_request(request)
    error_code = "INTERNAL_SERVER_ERROR"
    detail = "An internal server error occurred."
    retry_hint = "Please retry your request."

    exc_str = str(exc).lower()
    from app.engine.execution.control import RedisUnavailableError
    if isinstance(exc, RedisUnavailableError) or "redis" in exc_str or "connection closed by peer" in exc_str:
        error_code = "REDIS_UNAVAILABLE"
        detail = "Redis service is currently unreachable."
        retry_hint = "Retry after a few seconds or verify Redis connectivity."
    elif "celery" in exc_str or "broker" in exc_str or "queue" in exc_str:
        error_code = "QUEUE_UNAVAILABLE"
        detail = "Task queue is currently unavailable."
        retry_hint = "Wait a moment while the queue reconnects and retry."

    return JSONResponse(
        status_code=500,
        content={"error_code": error_code, "detail": detail, "retry_hint": retry_hint},
        headers=headers,
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    if isinstance(exc, HTTPException):
        headers = _cors_headers_for_request(request)
        if exc.headers:
            headers.update(exc.headers)
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
            headers=headers,
        )
    exc_msg = "[hidden in production]" if settings.is_production else redact(str(exc))
    logger.exception("Unhandled server exception on %s %s: %s", request.method, request.url.path, exc_msg)
    return await server_error_handler(request, exc)

_CREDENTIAL_PATHS = (
    "/auth/login",
    "/auth/register",
    "/auth/reset-password",
    "/auth/reset-password/confirm",
    "/auth/forgot-password",
    "/auth/change-password",
)


def _client_ip(request: Request) -> str:
    """Caller address as seen by our own proxies.

    Only the last TRUSTED_PROXY_HOPS entries of X-Forwarded-For were written by
    infrastructure we control; anything before them is caller-supplied.
    """
    hops = settings.TRUSTED_PROXY_HOPS
    forwarded = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if hops > 0 and forwarded:
        return forwarded[-min(hops, len(forwarded))]
    return request.client.host if request.client else "anon"


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    # Always allow CORS preflights through immediately
    if request.method == "OPTIONS":
        return await call_next(request)

    # Exclude health endpoints, docs, metrics, and CI endpoints
    path = request.url.path
    if (
        path.startswith("/health")
        or path in ("/ready", "/api/v1/health", "/api/v1/health/ready", "/", "/docs", "/openapi.json", "/redoc", "/metrics")
        or path.startswith("/api/v1/ci")
    ):
        return await call_next(request)

    client_ip = _client_ip(request)
    auth_header = request.headers.get("authorization", "")
    token = request.headers.get("x-api-key") or (auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else "")

    # Live exploration polls, SSE streams and session checks need headroom.
    is_exploration_or_auth = path.startswith("/api/v1/exploration") or path in ("/api/v1/auth/me", "/auth/me")
    override = getattr(app.state, "rate_limit_override", None)
    base_limit = override or (
        1200 if (not settings.is_production or settings.DEBUG) else settings.RATE_LIMIT_PER_MINUTE
    )
    limit = override or (max(base_limit, 1200) if (token or is_exploration_or_auth) else base_limit)

    # Tokens are not verified here, so an IP ceiling always applies: otherwise a
    # caller could get a fresh bucket by sending a different made-up token.
    buckets = [(f"ip_{client_ip}", limit * 3 if token else limit)]
    if token:
        buckets.append((token_bucket_key(token), limit))
    if settings.is_production and request.method == "POST" and path.endswith(_CREDENTIAL_PATHS):
        buckets.append((f"auth_{client_ip}", settings.AUTH_RATE_LIMIT_PER_MINUTE))

    for bucket, bucket_limit in buckets:
        allowed, retry_after = await rate_limiter.check_user_rate_limit(bucket, limit=bucket_limit, window_seconds=60)
        if not allowed:
            headers = _cors_headers_for_request(request)
            headers["Retry-After"] = str(retry_after)
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded"},
                headers=headers,
            )
    return await call_next(request)


app.include_router(auth.router)
app.include_router(auth.router, prefix="/api/v1")
app.include_router(organizations.router, prefix="/api/v1")
app.include_router(organizations.project_members_router, prefix="/api/v1")
app.include_router(ci.router, prefix="/api/v1")
app.include_router(projects.router, prefix="/api/v1")
app.include_router(credentials.router, prefix="/api/v1")
app.include_router(flows.router, prefix="/api/v1")
app.include_router(executions.router, prefix="/api/v1")
app.include_router(executions.validations_router, prefix="/api/v1")
app.include_router(executions.evidence_router, prefix="/api/v1")
app.include_router(suites.suites_router, prefix="/api/v1")
app.include_router(suites.suite_runs_router, prefix="/api/v1")
app.include_router(integrations.router, prefix="/api/v1")
app.include_router(integrations.project_integrations_router, prefix="/api/v1")
app.include_router(billing.router, prefix="/api/v1")
app.include_router(runs.router, prefix="/api/v1")
app.include_router(usage.router, prefix="/api/v1")
app.include_router(exploration.router, prefix="/api/v1")
app.include_router(exploration.router)
app.include_router(exploration.explorations_router, prefix="/api/v1")
app.include_router(exploration.explorations_router)
app.include_router(checks.router, prefix="/api/v1")
app.include_router(metrics.router)
app.include_router(viewport.router)


@app.get("/")
@app.get("/health/live")
@app.get("/health")
@app.get("/api/v1/health")
async def liveness():
    return {
        "status": "ok",
        "service": "kova-backend",
        "version": "0.1.0",
        "environment": settings.ENVIRONMENT,
    }


@app.get("/ready")
@app.get("/health/ready")
@app.get("/api/v1/health/ready")
async def readiness():
    """Report readiness telemetry: Postgres, Redis with TLS mode, and worker status."""
    pg_ok = True
    pg_error = None
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
    except Exception as e:
        pg_ok = False
        # The details name hosts and users, so they go to the log and not to the caller.
        pg_error = "unavailable"
        logger.warning("Readiness: database check failed: %s", e)

    redis_ok = True
    redis_error = None
    from app.core.redis_tls import redispy_ssl_kwargs, _mode
    is_tls = str(settings.REDIS_URL).startswith("rediss://")
    tls_mode = _mode() if is_tls else "disabled (internal private network)"
    try:
        from redis.asyncio import Redis as AsyncRedis
        r_kwargs: dict[str, object] = {"socket_connect_timeout": 2.0, "socket_timeout": 2.0}
        if is_tls:
            r_kwargs.update(redispy_ssl_kwargs())
        r = AsyncRedis.from_url(settings.REDIS_URL, **r_kwargs)
        try:
            await r.ping()
        finally:
            await r.aclose()
    except Exception as e:
        redis_ok = False
        redis_error = "unavailable"
        logger.warning("Readiness: Redis check failed: %s", e)

    from app.engine.worker_liveness import get_queued_status_payload, WorkerStatus
    worker_info = await get_queued_status_payload()
    worker_status_val = worker_info["status"]
    worker_count = worker_info["worker_count"] or 0
    worker_alive = worker_info["worker_alive"] is True

    is_healthy = pg_ok and redis_ok and worker_status_val == WorkerStatus.WORKER_ALIVE.value
    overall_status = "ok" if is_healthy else "degraded"

    payload = {
        "status": overall_status,
        "postgres": {
            "status": "ok" if pg_ok else "unreachable",
            "error": pg_error,
        },
        "redis": {
            "status": "ok" if redis_ok else "unreachable",
            "tls_mode": tls_mode,
            "error": redis_error,
        },
        "worker": {
            "status": worker_status_val,
            "count": worker_count,
            "message": worker_info["message"],
            "queue_backlog": worker_info.get("queue_backlog"),
        },
    }
    # Without the database nothing works, so tell the platform to stop sending traffic.
    return payload if pg_ok else JSONResponse(status_code=503, content=payload)
