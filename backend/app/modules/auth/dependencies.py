import hashlib
import logging
import uuid

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.ext.asyncio import AsyncSession

from app.infrastructure.database.session import get_session
from app.config.settings import settings
from app.modules.auth.token_scopes import token_may_call
from app.modules.checks.guests import GUEST_PATHS, is_guest
from app.modules.users.models import User
from app.modules.users.repository import UserRepository

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)

def _get_jwt_secret() -> str:
    if settings.JWT_SECRET_KEY:
        return settings.JWT_SECRET_KEY
    if settings.ALLOW_DEV_AUTH is True and not settings.is_production:
        return "dev-secret-key-change-me"
    raise RuntimeError("JWT_SECRET_KEY is not configured")


def _dev_auth_enabled() -> bool:
    return (
        settings.ALLOW_DEV_AUTH is True
        and not settings.is_production
        and not settings.OIDC_ISSUER_URL
    )


def password_fingerprint(password_hash: str | None) -> str:
    """Changes whenever the password does, so older tokens stop working."""
    return hashlib.sha256((password_hash or "").encode()).hexdigest()[:16]


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    request: Request = None,
    db: AsyncSession = Depends(get_session),
) -> User:
    user_repo = UserRepository(db)
    token = None
    if credentials and hasattr(credentials, "credentials"):
        token = credentials.credentials
    if not token and request is not None:
        token = request.headers.get("x-api-key")
        if not token:
            auth_header = request.headers.get("authorization", "")
            if auth_header.lower().startswith("bearer "):
                token = auth_header[7:].strip()

    if not token:
        if _dev_auth_enabled():
            default_id = uuid.UUID("00000000-0000-0000-0000-000000000001")
            user = await user_repo.get_or_create(default_id, "dev@kova.local", "Dev User")
            user._token_scopes = ["*"]
            return user
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    if token.startswith("kova_"):
        from app.modules.auth.token_service import verify_api_token
        api_token = await verify_api_token(db, token)
        if not api_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or revoked API token",
            )
        user_repo = UserRepository(db)
        user = await user_repo.get_by_id(api_token.user_id)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
            )
        # None is a token from before scopes existed; an empty list grants nothing.
        user._token_scopes = ["*"] if api_token.scopes is None else api_token.scopes
        if request is not None and not token_may_call(user._token_scopes, request.method, request.url.path):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: Token missing required scope for this action",
            )
        return user

    secret = _get_jwt_secret()

    try:
        decode_options: dict = {"require": ["exp"]}
        audience = settings.OIDC_AUDIENCE
        issuer = settings.effective_jwt_issuer
        if not audience:
            decode_options["verify_aud"] = False
        if not issuer:
            decode_options["verify_iss"] = False

        payload = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience=audience or None,
            issuer=issuer,
            options=decode_options,
        )
    except jwt.ExpiredSignatureError as cause:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
        ) from cause
    except (jwt.InvalidTokenError, jwt.PyJWTError) as e:
        logger.warning("JWT verification failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        ) from e

    # Password-reset (and any other special-purpose) tokens are not sessions.
    if payload.get("type") is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        )

    sub = payload.get("sub")
    if sub is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject",
        )

    try:
        user_id = uuid.UUID(sub)
    except ValueError as cause:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user ID in token",
        ) from cause

    email = payload.get("email", "")
    user_meta = payload.get("user_metadata") or {}
    name = user_meta.get("name") or user_meta.get("full_name")

    user_repo = UserRepository(db)
    # Only an external identity provider may introduce users we have never
    # seen. For our own tokens, a missing user means the account was deleted.
    if settings.OIDC_ISSUER_URL or _dev_auth_enabled():
        user = await user_repo.get_or_create(user_id, email, name)
    else:
        user = await user_repo.get_by_id(user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account no longer exists",
        )

    claimed = payload.get("pwv")
    if claimed is not None and claimed != password_fingerprint(user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired, please sign in again",
        )
    if is_guest(user) and request is not None and not _guest_may_call(request.url.path):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Add your email to use this part of Kova",
        )
    user._token_scopes = ["*"]
    return user


def _guest_may_call(path: str) -> bool:
    return any(path == allowed or path.startswith(f"{allowed}/") for allowed in GUEST_PATHS)


async def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    request: Request = None,
    db: AsyncSession = Depends(get_session),
) -> User | None:
    token = None
    if credentials and hasattr(credentials, "credentials"):
        token = credentials.credentials
    if not token and request is not None:
        token = request.headers.get("x-api-key")
        if not token:
            auth_header = request.headers.get("authorization", "")
            if auth_header.lower().startswith("bearer "):
                token = auth_header[7:].strip()
    if not token:
        return None
    try:
        return await get_current_user(credentials=credentials, request=request, db=db)
    except HTTPException:
        return None

