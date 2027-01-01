"""Start checkups, run them, and tell owners when something stops working."""

import base64
import html
import logging
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config.settings import settings
from app.engine.browser.egress import evaluate_url
from app.engine.checkup.engine import AppUnreachable, Checkup as CheckupRun
from app.engine.checkup.report import BROKEN, WORKS
from app.modules.checks.guests import is_guest
from app.modules.checks.models import Checkup, WatchedApp
from app.modules.credentials.crypto import decrypt_credential
from app.modules.credentials.models import Credential
from app.modules.email.service import email_service
from app.modules.projects.models import Project
from app.modules.users.models import User

logger = logging.getLogger(__name__)

ACTIVE = ("queued", "running")
STALE_AFTER = timedelta(minutes=12)
KEPT_CHECKUPS = 30


class CheckError(Exception):
    """A problem to show the owner in plain words."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def normalise_url(raw: str) -> str:
    """Accept what people actually paste, such as 'myapp.lovable.app'."""
    text = (raw or "").strip()
    if not text:
        raise CheckError("Paste the link to your app.")
    if "://" not in text:
        # A dev server on your own machine rarely has a certificate.
        local = re.match(r"(localhost|127\.0\.0\.1)(:\d+)?(/|$)", text, re.IGNORECASE)
        text = f"{'http' if local else 'https'}://{text}"
    parsed = urlparse(text)
    host = parsed.hostname or ""
    if parsed.scheme not in ("http", "https") or not host or " " in host or ("." not in host and host != "localhost"):
        raise CheckError("That does not look like a web address. It should look like myapp.com.")
    if len(text) > 2000:
        raise CheckError("That address is too long.")
    if not evaluate_url(text).safe:
        raise CheckError(
            "Kova cannot open that address. Check the spelling, and use the public link to your live app, "
            "not one that only works on your own computer or network."
        )
    return text


def verify_token(app: WatchedApp) -> str:
    """The app's ownership token, made the first time it is needed."""
    if not app.verify_token:
        app.verify_token = secrets.token_urlsafe(24)
    return app.verify_token


async def find_or_create_app(db: AsyncSession, user: User, url: str) -> WatchedApp:
    host = urlparse(url).netloc.lower()
    rows = await db.execute(
        select(WatchedApp, Project)
        .join(Project, Project.id == WatchedApp.project_id)
        .where(WatchedApp.user_id == user.id)
    )
    apps = rows.all()
    for app, project in apps:
        if urlparse(project.base_url).netloc.lower() == host:
            project.base_url = url
            return app

    if len(apps) >= settings.FREE_APP_LIMIT:
        raise CheckError(
            "The free plan watches one app. Remove your other app first, "
            "or join the waiting list for more.",
            status_code=402,
        )
    project = Project(user_id=user.id, name=host[:255], base_url=url)
    db.add(project)
    await db.flush()
    app = WatchedApp(project_id=project.id, user_id=user.id)
    db.add(app)
    await db.flush()
    return app


async def start_checkup(db: AsyncSession, app: WatchedApp, trigger: str = "manual") -> Checkup:
    """Queue a checkup, or return the one already under way. Commits."""
    cutoff = datetime.now(timezone.utc) - STALE_AFTER
    running = (await db.execute(
        select(Checkup)
        .where(Checkup.project_id == app.project_id, Checkup.status.in_(ACTIVE), Checkup.created_at > cutoff)
        .limit(1)
    )).scalar_one_or_none()
    if running:
        return running

    verify_token(app)
    checkup = Checkup(project_id=app.project_id, trigger=trigger, results=[], screenshots={})
    db.add(checkup)
    await db.commit()
    await db.refresh(checkup)
    try:
        enqueue(checkup.id)
    except Exception:
        logger.exception("Could not queue checkup %s", checkup.id)
        checkup.status = "failed"
        checkup.error_message = "Kova could not start the check. Please try again in a minute."
        await db.commit()
    return checkup


def enqueue(checkup_id: uuid.UUID) -> None:
    from app.workers.celery_app import get_queue_for_plan
    from app.workers.tasks.checkup import run_checkup

    run_checkup.apply_async(args=[str(checkup_id)], queue=get_queue_for_plan(None))


def expire_if_stuck(checkup: Checkup) -> bool:
    """Give up on a checkup whose worker died. True when it changed; the caller commits."""
    created = checkup.created_at
    if not created.tzinfo:
        created = created.replace(tzinfo=timezone.utc)
    if checkup.status not in ACTIVE or datetime.now(timezone.utc) - created <= STALE_AFTER:
        return False
    checkup.status = "failed"
    checkup.error_message = "The check took too long and was stopped. Please try again."
    return True


async def latest_login(db: AsyncSession, project: Project) -> dict | None:
    if not project.test_credentials_ref:
        return None
    credential = await db.get(Credential, project.test_credentials_ref)
    if not credential or credential.project_id != project.id:
        return None
    return {"email": credential.email, "password": decrypt_credential(credential.password)}


async def run(session_factory, checkup_id: uuid.UUID) -> None:
    """Run a queued checkup, saving each result as soon as it is proven."""
    async with session_factory() as db:
        claimed = await db.execute(
            update(Checkup)
            .where(Checkup.id == checkup_id, Checkup.status == "queued")
            .values(status="running", current_step="Opening your app")
        )
        await db.commit()
        if not claimed.rowcount:
            return
        checkup = await db.get(Checkup, checkup_id)
        app = await db.get(WatchedApp, checkup.project_id)
        project = await db.get(Project, checkup.project_id)

        async def on_progress(title: str, url: str, frame: bytes | None) -> None:
            checkup.current_step = title[:255]
            if frame:
                checkup.live_frame = base64.b64encode(frame).decode()
            await db.commit()

        async def on_result(result, frame: bytes | None) -> None:
            checkup.results = [*checkup.results, result.as_dict()]
            if frame:
                checkup.screenshots = {**checkup.screenshots, result.key: base64.b64encode(frame).decode()}
            await db.commit()

        try:
            await CheckupRun(
                project.base_url,
                owner_token=app.verify_token,
                allow_test_data=app.allow_test_data,
                login=await latest_login(db, project),
                on_progress=on_progress,
                on_result=on_result,
            ).run()
            checkup.status = "done"
        except AppUnreachable as error:
            logger.info("Checkup %s could not reach the app: %s", checkup_id, error)
            checkup.status = "failed"
            checkup.error_message = (
                "Kova could not open your app. Check the link works in a private browser window, then try again."
            )
        except BaseException:
            logger.exception("Checkup %s failed", checkup_id)
            checkup.status = "failed"
            checkup.error_message = "The check stopped unexpectedly. This is a problem on Kova's side. Please try again."
            raise
        finally:
            checkup.current_step = None
            checkup.live_frame = None
            checkup.finished_at = datetime.now(timezone.utc)
            await db.commit()

        await _notify_if_newly_broken(db, checkup, app, project)
        await _prune(db, checkup.project_id)


async def _notify_if_newly_broken(db, checkup: Checkup, app: WatchedApp, project: Project) -> None:
    """Email the owner about things that worked last time and are broken now."""
    if checkup.trigger != "daily":
        return
    async def latest(*statuses: str) -> Checkup | None:
        return (await db.execute(
            select(Checkup)
            .where(
                Checkup.project_id == checkup.project_id, Checkup.status.in_(statuses), Checkup.id != checkup.id
            )
            .order_by(Checkup.created_at.desc())
            .limit(1)
        )).scalar_one_or_none()

    if checkup.status == "failed":
        # Tell them when the app goes down, not on every day it stays down.
        previous = await latest("done", "failed")
        newly = [{"summary": checkup.error_message}] if previous and previous.status == "done" else []
    else:
        previous = await latest("done")
        before = {r["key"]: r["status"] for r in previous.results} if previous else {}
        newly = [r for r in checkup.results if r["status"] == BROKEN and before.get(r["key"]) == WORKS]
    user = await db.get(User, app.user_id)
    if not newly or not user or is_guest(user) or not email_service.is_configured:
        return

    link = f"{settings.FRONTEND_URL.rstrip('/')}/check/{checkup.id}"
    items = "".join(f"<li>{html.escape(r['summary'])}</li>" for r in newly)
    try:
        email_service.send_email(
            user.email,
            f"Something broke on {project.name}",
            f"<p>These worked before and do not now:</p><ul>{items}</ul>"
            f"<p><a href='{html.escape(link)}'>See what happened and how to fix it</a></p>"
            "<p>To stop these emails, turn off daily checks in Kova.</p>",
        )
    except Exception:
        logger.exception("Could not email about checkup %s", checkup.id)


async def _prune(db: AsyncSession, project_id: uuid.UUID) -> None:
    keep = (
        select(Checkup.id).where(Checkup.project_id == project_id)
        .order_by(Checkup.created_at.desc()).limit(KEPT_CHECKUPS)
    )
    await db.execute(delete(Checkup).where(Checkup.project_id == project_id, Checkup.id.not_in(keep)))
    await db.commit()


async def start_due_checkups(db: AsyncSession) -> int:
    """Start today's checkup for every app whose turn has come."""
    now = datetime.now(timezone.utc)
    due = (await db.execute(
        select(WatchedApp.project_id).where(WatchedApp.daily.is_(True), WatchedApp.next_run_at <= now).limit(200)
    )).scalars().all()
    started = 0
    for project_id in due:
        # The conditional update means only one scheduler can claim an app.
        claimed = await db.execute(
            update(WatchedApp)
            .where(WatchedApp.project_id == project_id, WatchedApp.next_run_at <= now)
            .values(next_run_at=now + timedelta(days=1))
        )
        await db.commit()
        if claimed.rowcount:
            await start_checkup(db, await db.get(WatchedApp, project_id), trigger="daily")
            started += 1
    return started


async def count_recent_checkups(db: AsyncSession, project_id: uuid.UUID) -> int:
    since = datetime.now(timezone.utc) - timedelta(days=1)
    return await db.scalar(
        select(func.count()).select_from(Checkup)
        .where(Checkup.project_id == project_id, Checkup.created_at > since)
    )
