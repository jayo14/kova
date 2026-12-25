"""Daily checks run when due, and only real changes reach the owner's inbox."""

from datetime import datetime, timedelta, timezone

import pytest

from app.modules.checks import service
from app.modules.checks.models import Checkup, WatchedApp
from app.modules.email.service import EmailService, email_service
from app.modules.projects.models import Project
from app.modules.users.models import User


@pytest.fixture
def inbox(monkeypatch):
    sent: list[str] = []
    monkeypatch.setattr(EmailService, "is_configured", property(lambda self: True))
    monkeypatch.setattr(email_service, "send_email", lambda to, subject, body: sent.append(body))
    return sent


@pytest.fixture
async def watched(db_session):
    user = User(email="owner@example.com")
    db_session.add(user)
    await db_session.flush()
    project = Project(user_id=user.id, name="shop", base_url="https://example.com")
    db_session.add(project)
    await db_session.flush()
    app = WatchedApp(project_id=project.id, user_id=user.id, daily=True,
                     next_run_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    db_session.add(app)
    await db_session.commit()
    return app, project


@pytest.mark.asyncio
async def test_a_due_app_is_checked_once_a_day(db_session, watched, monkeypatch):
    queued = []
    monkeypatch.setattr(service, "enqueue", queued.append)

    assert await service.start_due_checkups(db_session) == 1
    assert await service.start_due_checkups(db_session) == 0
    assert len(queued) == 1


async def _finish(db, watched, status, signup=None, age=0):
    app, project = watched
    checkup = Checkup(
        project_id=project.id, trigger="daily", status=status, screenshots={},
        results=[{"key": "signup", "status": signup, "summary": "Sign up fails"}] if signup else [],
        error_message="Kova could not open your app." if status == "failed" else None,
        created_at=datetime.now(timezone.utc) - timedelta(days=age),
    )
    db.add(checkup)
    await db.commit()
    await service._notify_if_newly_broken(db, checkup, app, project)


@pytest.mark.asyncio
async def test_the_owner_hears_about_a_break_once(db_session, watched, inbox):
    await _finish(db_session, watched, "done", "works", age=3)
    await _finish(db_session, watched, "done", "broken", age=2)
    await _finish(db_session, watched, "done", "broken", age=1)

    assert len(inbox) == 1 and "Sign up fails" in inbox[0]


@pytest.mark.asyncio
async def test_an_outage_sends_one_email_not_one_a_day(db_session, watched, inbox):
    await _finish(db_session, watched, "done", "works", age=3)
    await _finish(db_session, watched, "failed", age=2)
    await _finish(db_session, watched, "failed", age=1)

    assert len(inbox) == 1
