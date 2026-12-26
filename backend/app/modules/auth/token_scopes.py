from __future__ import annotations

import logging
import re
from typing import Callable, Iterable

from fastapi import Depends, HTTPException, Request, status

logger = logging.getLogger(__name__)

# Standard scopes
SCOPE_ALL = "*"
SCOPE_FLOWS_READ = "flows:read"
SCOPE_FLOWS_WRITE = "flows:write"
SCOPE_EXECUTIONS_READ = "executions:read"
SCOPE_EXECUTIONS_WRITE = "executions:write"
SCOPE_CI_VALIDATE = "ci:validate"
SCOPE_INTEGRATIONS_MANAGE = "integrations:manage"
SCOPE_ORG_MANAGE = "org:manage"

ALL_SCOPES = {
    SCOPE_ALL,
    SCOPE_FLOWS_READ,
    SCOPE_FLOWS_WRITE,
    SCOPE_EXECUTIONS_READ,
    SCOPE_EXECUTIONS_WRITE,
    SCOPE_CI_VALIDATE,
    SCOPE_INTEGRATIONS_MANAGE,
    SCOPE_ORG_MANAGE,
}


def has_scope(granted_scopes: Iterable[str] | None, required_scope: str) -> bool:
    """Check if granted scopes satisfy the required scope."""
    if not granted_scopes:
        return False
    granted_set = set(granted_scopes)
    if SCOPE_ALL in granted_set:
        return True
    if required_scope in granted_set:
        return True

    # Check prefix wildcard, e.g. 'flows:*' satisfies 'flows:read'
    if ":" in required_scope:
        domain = required_scope.split(":", 1)[0]
        if f"{domain}:*" in granted_set:
            return True

    return False


# What a limited token needs in order to change something. A path not listed here,
# including everything about the account and billing, is closed to limited tokens.
_WRITES: tuple[tuple[str, str], ...] = (
    (r"/flows(/|:|$)|/suites(/|$)|/projects/[^/]+/flows", SCOPE_FLOWS_WRITE),
    (r"/(executions|runs|explorations?|checks)(/|$)", SCOPE_EXECUTIONS_WRITE),
    (r"/ci(/|$)", SCOPE_CI_VALIDATE),
    (r"(/projects/[^/]+)?/integrations(/|$)", SCOPE_INTEGRATIONS_MANAGE),
    (r"/orgs(/|$)|/projects/[^/]+/members(/|$)", SCOPE_ORG_MANAGE),
)


def token_may_call(granted: Iterable[str], method: str, path: str) -> bool:
    """Whether an API token with these scopes may make this request at all."""
    if SCOPE_ALL in granted:
        return True
    if method in ("GET", "HEAD", "OPTIONS"):
        return bool(granted)
    route = path.removeprefix("/api/v1")
    return any(re.match(pattern, route) and has_scope(granted, scope) for pattern, scope in _WRITES)


def require_scope(required_scope: str) -> Callable:
    """FastAPI dependency to enforce API token scope on endpoints."""
    from app.modules.auth.dependencies import get_current_user
    from app.modules.users.models import User

    async def _scope_checker(
        user: User = Depends(get_current_user),
    ) -> User:
        user_scopes = getattr(user, "_token_scopes", [SCOPE_ALL])
        if not has_scope(user_scopes, required_scope):
            logger.warning(
                "User %s attempted action requiring '%s' with token scopes %s",
                user.id,
                required_scope,
                user_scopes,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Forbidden: Token missing required scope '{required_scope}'",
            )
        return user

    return _scope_checker
