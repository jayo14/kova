"""The whole product for a new user: paste a link, see what works, keep watching."""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.auth import _find_user_by_email, _require_strong_password, create_access_token, hash_password
from app.config.settings import settings
from app.engine.checkup.engine import OWNERSHIP_META
from app.infrastructure.database.session import get_session
from app.modules.auth.dependencies import get_current_user, get_optional_current_user
from app.modules.auth.rate_limiter import rate_limiter
from app.modules.checks import service
from app.modules.checks.guests import is_guest, new_guest_email
from app.modules.checks.models import Checkup, WaitlistEntry, WatchedApp
from app.modules.credentials.models import Credential
from app.modules.credentials.schemas import CredentialCreate
from app.modules.credentials.service import CredentialService
from app.modules.email.service import email_service
from app.modules.projects.models import Project
from app.modules.users.models import User

router = APIRouter(prefix="/checks", tags=["checks"])

HOUR = 3600


class StartRequest(BaseModel):
    url: str = Field(max_length=2000)


class LoginDetails(BaseModel):
    email: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=500)


class RunRequest(BaseModel):
    allow_test_data: bool | None = None
    login: LoginDetails | None = None


class DailyRequest(BaseModel):
    enabled: bool


class KeepRequest(BaseModel):
    email: EmailStr
    password: str | None = None


class AdoptRequest(BaseModel):
    guest_token: str


class WaitlistRequest(BaseModel):
    email: EmailStr
    plan: str = Field(pattern="^(builder|studio)$")


async def _limit(bucket: str, limit: int, window: int, message: str) -> None:
    allowed, _ = await rate_limiter.check_user_rate_limit(bucket, limit=limit, window_seconds=window)
    if not allowed:
        raise HTTPException(429, message)


def _client(request: Request) -> str:
    from app.main import _client_ip

    return _client_ip(request)


def _fail(error: service.CheckError) -> HTTPException:
    return HTTPException(error.status_code, str(error))


async def _own_app(db: AsyncSession, user: User, project_id: uuid.UUID) -> WatchedApp:
    app = await db.get(WatchedApp, project_id)
    if not app or app.user_id != user.id:
        raise HTTPException(404, "App not found")
    return app


def _summary(results: list) -> str:
    statuses = {r["status"] for r in results}
    if "broken" in statuses:
        return "broken"
    return "works" if "works" in statuses else "unknown"


def _checkup_view(checkup: Checkup, app: WatchedApp, project: Project, user: User) -> dict:
    return {
        "id": str(checkup.id),
        "app_id": str(project.id),
        "url": project.base_url,
        "status": checkup.status,
        "current_step": checkup.current_step,
        "live_frame": checkup.live_frame,
        "results": [
            {**result, "screenshot": checkup.screenshots.get(result["key"])} for result in checkup.results
        ],
        "error_message": checkup.error_message,
        "created_at": checkup.created_at,
        "finished_at": checkup.finished_at,
        "daily": app.daily,
        "allow_test_data": app.allow_test_data,
        "verify_tag": f'<meta name="{OWNERSHIP_META}" content="{app.verify_token}">' if app.verify_token else None,
        "has_login": project.test_credentials_ref is not None,
        "is_guest": is_guest(user),
        "email_alerts": email_service.is_configured,
    }


@router.post("", status_code=201)
async def start(
    data: StartRequest,
    request: Request,
    user: User | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Check an app. A visitor without an account is given an anonymous one."""
    try:
        url = service.normalise_url(data.url)
    except service.CheckError as error:
        raise _fail(error) from error

    await _limit(
        f"checks_{_client(request)}", settings.CHECKS_PER_IP_PER_HOUR, HOUR,
        "That is a lot of checks. Please wait a while and try again.",
    )
    token = None
    if user is None:
        user = User(email=new_guest_email())
        db.add(user)
        await db.flush()
        token = create_access_token(user)

    try:
        app = await service.find_or_create_app(db, user, url)
    except service.CheckError as error:
        raise _fail(error) from error
    checkup = await service.start_checkup(db, app, trigger="first")
    await db.commit()
    return {"checkup_id": str(checkup.id), "app_id": str(app.project_id), "access_token": token}


@router.get("/apps")
async def list_apps(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_session)):
    rows = (await db.execute(
        select(WatchedApp, Project)
        .join(Project, Project.id == WatchedApp.project_id)
        .where(WatchedApp.user_id == user.id)
        .order_by(WatchedApp.created_at.desc())
    )).all()
    apps = []
    for app, project in rows:
        latest = (await db.execute(
            select(Checkup.id, Checkup.status, Checkup.results, Checkup.created_at)
            .where(Checkup.project_id == project.id)
            .order_by(Checkup.created_at.desc()).limit(1)
        )).first()
        apps.append({
            "app_id": str(project.id),
            "name": project.name,
            "url": project.base_url,
            "daily": app.daily,
            "checkup_id": str(latest.id) if latest else None,
            "checkup_status": latest.status if latest else None,
            "health": _summary(latest.results) if latest else "unknown",
            "checked_at": latest.created_at if latest else None,
        })
    return {"apps": apps, "email_alerts": email_service.is_configured, "is_guest": is_guest(user)}


@router.post("/apps/{project_id}/run", status_code=201)
async def run_again(
    project_id: uuid.UUID,
    data: RunRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    app = await _own_app(db, user, project_id)
    if await service.count_recent_checkups(db, project_id) >= settings.CHECKS_PER_APP_PER_DAY:
        raise HTTPException(429, "This app has reached today's check limit. Try again tomorrow.")
    project = await db.get(Project, project_id)
    if data.allow_test_data is not None:
        app.allow_test_data = data.allow_test_data
    if data.login:
        credentials = CredentialService(db)
        if project.test_credentials_ref:
            old = await db.get(Credential, project.test_credentials_ref)
            project.test_credentials_ref = None
            if old and old.project_id == project.id:
                await db.delete(old)
        created = await credentials.create_credential(
            project.id, CredentialCreate(name="Test login", email=data.login.email, password=data.login.password)
        )
        project.test_credentials_ref = created.id
    checkup = await service.start_checkup(db, app)
    await db.commit()
    return {"checkup_id": str(checkup.id)}


@router.post("/apps/{project_id}/daily")
async def set_daily(
    project_id: uuid.UUID,
    data: DailyRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    app = await _own_app(db, user, project_id)
    if data.enabled and is_guest(user):
        raise HTTPException(403, "Add your email first, so Kova can tell you when something breaks.")
    app.daily = data.enabled
    app.next_run_at = datetime.now(timezone.utc) + timedelta(days=1) if data.enabled else None
    await db.commit()
    return {"daily": app.daily, "email_alerts": email_service.is_configured}


@router.delete("/apps/{project_id}", status_code=204)
async def remove_app(
    project_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    await _own_app(db, user, project_id)
    await db.delete(await db.get(Project, project_id))
    await db.commit()


@router.post("/keep")
async def keep_account(
    data: KeepRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Turn a visitor into an account holder, keeping what they checked."""
    if not is_guest(user):
        raise HTTPException(400, "You already have an account.")
    if await _find_user_by_email(db, data.email):
        raise HTTPException(409, "You already have an account with that email. Sign in to keep this app.")
    if data.password:
        user.password_hash = hash_password(_require_strong_password(data.password))
    elif not email_service.is_configured:
        raise HTTPException(400, "Choose a password, so you can sign in again.")
    user.email = data.email
    await db.commit()
    return {
        "access_token": create_access_token(user),
        "user": {"id": str(user.id), "email": user.email, "name": user.name},
    }


@router.post("/adopt")
async def adopt(
    data: AdoptRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Move apps checked before signing in onto the signed-in account."""
    from fastapi.security import HTTPAuthorizationCredentials

    guest = await get_current_user(
        credentials=HTTPAuthorizationCredentials(scheme="Bearer", credentials=data.guest_token),
        request=None,
        db=db,
    )
    if not is_guest(guest) or is_guest(user):
        raise HTTPException(400, "Nothing to move.")
    owned = await db.scalar(select(func.count()).select_from(WatchedApp).where(WatchedApp.user_id == user.id))
    moved = 0
    for app in (await db.execute(select(WatchedApp).where(WatchedApp.user_id == guest.id))).scalars().all():
        if owned + moved >= settings.FREE_APP_LIMIT:
            break
        project = await db.get(Project, app.project_id)
        project.user_id = app.user_id = user.id
        moved += 1
    await db.commit()
    return {"moved": moved}


@router.post("/waitlist", status_code=201)
async def join_waitlist(data: WaitlistRequest, request: Request, db: AsyncSession = Depends(get_session)):
    await _limit(f"waitlist_{_client(request)}", 10, HOUR, "Please try again later.")
    await db.merge(WaitlistEntry(email=data.email.lower(), plan=data.plan))
    await db.commit()
    return {"joined": True}


@router.get("/{checkup_id}")
async def get_checkup(
    checkup_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    checkup = await db.get(Checkup, checkup_id)
    if not checkup:
        raise HTTPException(404, "Check not found")
    app = await _own_app(db, user, checkup.project_id)
    if checkup.status in service.ACTIVE and datetime.now(timezone.utc) - _aware(checkup.created_at) > service.STALE_AFTER:
        checkup.status = "failed"
        checkup.error_message = "The check took too long and was stopped. Please try again."
        await db.commit()
    return _checkup_view(checkup, app, await db.get(Project, checkup.project_id), user)


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)
