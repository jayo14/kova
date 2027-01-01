import html
from datetime import datetime, timedelta, timezone
from typing import Any
import jwt
import bcrypt as py_bcrypt
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from app.modules.email.service import email_service
from fastapi.responses import JSONResponse
from pydantic import BaseModel, EmailStr
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
import uuid

import logging
import redis.asyncio as aioredis

from app.infrastructure.database.session import get_session
from app.modules.checks.guests import is_guest
from app.modules.users.models import User
from app.config.settings import settings
from app.core.redis_tls import redispy_ssl_kwargs
from app.modules.auth.dependencies import (
    _get_jwt_secret,
    get_current_user,
    password_fingerprint,
)

logger = logging.getLogger(__name__)

async def _get_redis() -> aioredis.Redis | None:
    try:
        kwargs: dict[str, Any] = {"decode_responses": True}
        if settings.REDIS_URL.startswith("rediss://"):
            kwargs.update(redispy_ssl_kwargs())
        return aioredis.from_url(settings.REDIS_URL, **kwargs)
    except Exception as e:
        logger.debug("Failed to connect to redis: %s", e)
        return None

router = APIRouter(prefix="/auth", tags=["auth"])


MIN_PASSWORD_LENGTH = 8


def _require_strong_password(password: str | None) -> str:
    if not password or len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Password must be at least {MIN_PASSWORD_LENGTH} characters long",
        )
    return password


async def _find_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(select(User).where(func.lower(User.email) == email.lower()))
    return result.scalars().first()


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class UpdateProfileRequest(BaseModel):
    name: str | None = None
    email: EmailStr | None = None
    current_password: str | None = None


def _require_current_password(user: User, password: str | None) -> None:
    """A borrowed session must not be enough to take over the account."""
    if user.password_hash and not (password and verify_password(password, user.password_hash)):
        raise HTTPException(status_code=400, detail="Current password is incorrect")


def create_access_token(user: User) -> str:
    expires = datetime.now(timezone.utc) + timedelta(days=7)
    to_encode = {
        "exp": expires,
        "sub": str(user.id),
        "email": user.email,
        "user_metadata": {"name": user.name},
        "pwv": password_fingerprint(user.password_hash),
        "iss": settings.effective_jwt_issuer or "kova",
        "aud": settings.OIDC_AUDIENCE or "authenticated",
    }
    # Since we are replacing the external Identity Provider, we must sign the JWT ourselves.
    secret = _get_jwt_secret()
    encoded_jwt = jwt.encode(to_encode, secret, algorithm="HS256")
    return encoded_jwt


def hash_password(password: str) -> str:
    return py_bcrypt.hashpw(password.encode("utf-8"), py_bcrypt.gensalt()).decode("utf-8")

def verify_password(password: str, hashed: str) -> bool:
    return py_bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))


def _send_set_password_link(user: User, background_tasks: BackgroundTasks) -> None:
    """Email a single-use link, valid for an hour, that sets the password."""
    to_encode = {
        "exp": datetime.now(timezone.utc) + timedelta(hours=1),
        "sub": str(user.id),
        "type": "reset",
        "jti": str(uuid.uuid4()),
        "pwv": password_fingerprint(user.password_hash),
    }
    reset_token = jwt.encode(to_encode, _get_jwt_secret(), algorithm="HS256")
    link = f"{settings.FRONTEND_URL.rstrip('/')}/auth/reset-password?token={reset_token}"
    html_content = (
        f"<h2>Choose your password</h2><p>Click <a href='{link}'>here</a> to set it. "
        "This link expires in 1 hour.</p>"
    )
    background_tasks.add_task(email_service.send_email, user.email, "Set your Kova password", html_content)


@router.post("/register", response_model=TokenResponse)
async def register(req: RegisterRequest, background_tasks: BackgroundTasks, db: AsyncSession = Depends(get_session)):
    _require_strong_password(req.password)
    existing = await _find_user_by_email(db, req.email)
    if existing and not existing.password_hash and email_service.is_configured:
        # Invited, or signed up with only an email. A link to that inbox proves
        # who is asking; setting the password here would let anyone claim it.
        _send_set_password_link(existing, background_tasks)
        # Returned, not raised: FastAPI drops background tasks on an exception.
        return JSONResponse(
            status_code=400,
            content={"detail": "This email is already set up. We have emailed you a link to choose your password."},
            background=background_tasks,
        )
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        email=req.email,
        password_hash=hash_password(req.password),
        name=req.name,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)

    token = create_access_token(new_user)
    
    # Send welcome email asynchronously
    safe_name = html.escape(new_user.name or "User")
    html_content = f"<h2>Welcome to Kova, {safe_name}!</h2><p>Your autonomous software testing journey starts here.</p>"
    background_tasks.add_task(email_service.send_email, new_user.email, "Welcome to Kova", html_content)
    
    return TokenResponse(
        access_token=token,
        user={"id": str(new_user.id), "email": new_user.email, "name": new_user.name},
    )


@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_session)):
    user = await _find_user_by_email(db, req.email)

    if not user or not user.password_hash:
        raise HTTPException(status_code=401, detail="Invalid email or password")
        
    if not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(user)
    return TokenResponse(
        access_token=token,
        user={"id": str(user.id), "email": user.email, "name": user.name},
    )


@router.get("/me")
async def get_me(user: User = Depends(get_current_user)):
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "onboarding_step": getattr(user, "onboarding_step", 0) or 0,
        "has_password": bool(user.password_hash),
    }


@router.patch("/me")
async def update_profile(
    req: UpdateProfileRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    if is_guest(user):
        raise HTTPException(status_code=403, detail="Add your email first")
    if req.name is not None:
        user.name = req.name.strip()[:255] or None
    if req.email and req.email.lower() != (user.email or "").lower():
        _require_current_password(user, req.current_password)
        if await _find_user_by_email(db, req.email):
            raise HTTPException(status_code=400, detail="Email already registered")
        user.email = req.email
    await db.commit()
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "access_token": create_access_token(user),
    }


class UpdateOnboardingRequest(BaseModel):
    step: int


@router.patch("/me/onboarding")
async def update_onboarding_step(
    req: UpdateOnboardingRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    user.onboarding_step = req.step
    await db.commit()
    return {"onboarding_step": user.onboarding_step}

class ResetPasswordRequest(BaseModel):
    email: EmailStr

@router.post("/reset-password")
async def reset_password(req: ResetPasswordRequest, background_tasks: BackgroundTasks, db: AsyncSession = Depends(get_session)):
    user = await _find_user_by_email(db, req.email)

    if user:
        _send_set_password_link(user, background_tasks)

    # Always return success to prevent email enumeration
    return {"message": "If that email exists, we sent a password reset link."}


_USED_RESET_TOKENS: set[str] = set()


class ResetPasswordConfirmRequest(BaseModel):
    token: str
    new_password: str


class ChangePasswordRequest(BaseModel):
    current_password: str | None = None
    new_password: str | None = None
    password: str | None = None


@router.post("/reset-password/confirm")
async def confirm_reset_password(
    req: ResetPasswordConfirmRequest,
    db: AsyncSession = Depends(get_session),
):
    _require_strong_password(req.new_password)

    try:
        secret = _get_jwt_secret()
        payload = jwt.decode(req.token, secret, algorithms=["HS256"])
    except jwt.ExpiredSignatureError as cause:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has expired",
        ) from cause
    except Exception as cause:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset token",
        ) from cause

    if payload.get("type") != "reset":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid token type",
        )

    token_id = payload.get("jti") or req.token
    if token_id in _USED_RESET_TOKENS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has already been used",
        )

    redis_client = await _get_redis()
    redis_key = f"used_reset_jti:{token_id}"
    if redis_client:
        try:
            val = await redis_client.get(redis_key)
            if val:
                _USED_RESET_TOKENS.add(token_id)
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Reset token has already been used",
                )
        except HTTPException:
            await redis_client.aclose()
            raise
        except Exception as e:
            logger.debug("Redis error checking reset jti: %s", e)

    sub = payload.get("sub")
    if not sub:
        if redis_client:
            await redis_client.aclose()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token missing subject",
        )

    try:
        user_id = uuid.UUID(sub)
    except ValueError as cause:
        if redis_client:
            await redis_client.aclose()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID in token",
        ) from cause

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        if redis_client:
            await redis_client.aclose()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    claimed = payload.get("pwv")
    if claimed is not None and claimed != password_fingerprint(user.password_hash):
        if redis_client:
            await redis_client.aclose()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has already been used",
        )

    user.password_hash = hash_password(req.new_password)
    _USED_RESET_TOKENS.add(token_id)
    await db.commit()

    if redis_client:
        try:
            exp = payload.get("exp")
            ttl = 3600
            if exp:
                remaining = int(exp - datetime.now(timezone.utc).timestamp())
                ttl = max(remaining, 60)
            await redis_client.set(redis_key, "1", ex=ttl)
        except Exception as e:
            logger.debug("Redis error storing reset jti: %s", e)
        finally:
            await redis_client.aclose()

    return {"message": "Password reset successfully"}


@router.post("/change-password")
async def change_password(
    req: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    pwd = _require_strong_password(req.new_password or req.password)
    _require_current_password(user, req.current_password)

    user.password_hash = hash_password(pwd)
    await db.commit()
    # Every older session is now invalid; hand this caller a fresh one.
    return {
        "message": "Password updated successfully",
        "access_token": create_access_token(user),
    }


@router.delete("/me")
async def delete_me(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    # The database removes what the account owns. Deleting through the session
    # would first try to leave those projects without an owner, which is refused.
    await db.execute(delete(User).where(User.id == user.id))
    await db.commit()
    return {"message": "Account deleted successfully"}


class CreateApiTokenRequest(BaseModel):
    name: str = "Default Token"
    scopes: list[str] = ["*"]


class ApiTokenResponse(BaseModel):
    id: uuid.UUID
    name: str
    scopes: list[str] = ["*"]
    token: str | None = None
    created_at: datetime
    last_used_at: datetime | None = None


@router.post("/tokens", response_model=ApiTokenResponse, status_code=201)
async def create_token(
    data: CreateApiTokenRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Generate a new API token for CI or programmatic access."""
    from app.modules.auth.token_service import create_api_token
    token_obj, raw_token = await create_api_token(db, user.id, data.name, scopes=data.scopes)
    await db.commit()
    return ApiTokenResponse(
        id=token_obj.id,
        name=token_obj.name,
        scopes=token_obj.scopes or ["*"],
        token=raw_token,
        created_at=token_obj.created_at,
        last_used_at=token_obj.last_used_at,
    )


@router.get("/tokens", response_model=list[ApiTokenResponse])
async def list_tokens(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """List all active API tokens for current user."""
    from app.modules.auth.token_service import list_api_tokens
    tokens = await list_api_tokens(db, user.id)
    return [
        ApiTokenResponse(
            id=t.id,
            name=t.name,
            scopes=t.scopes or ["*"],
            created_at=t.created_at,
            last_used_at=t.last_used_at,
        )
        for t in tokens
    ]


@router.delete("/tokens/{id}", status_code=204)
async def delete_token(
    id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Revoke an API token."""
    from app.modules.auth.token_service import delete_api_token
    deleted = await delete_api_token(db, user.id, id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API token not found",
        )
    await db.commit()
    return None

