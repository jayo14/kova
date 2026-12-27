"""Integrations API routes: GitHub & GitLab webhooks and repository connections."""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.api import get_current_user, get_session
from app.modules.integrations.github.webhook import verify_github_signature
from app.modules.integrations.gitlab.webhook import verify_gitlab_token
from app.modules.integrations.models import Integration, IntegrationEvent
from app.modules.integrations.orchestrator import IntegrationOrchestrator
from app.modules.integrations.repository import IntegrationRepository
from app.modules.integrations.schemas import (
    IntegrationCreate,
    IntegrationRead,
)
from app.modules.projects.repository import ProjectRepository
from app.modules.users.models import User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/integrations", tags=["integrations"])
project_integrations_router = APIRouter(tags=["project-integrations"])


async def _run_orchestrator_task(
    event_id: uuid.UUID, pr_num: int | None, session_factory: async_sessionmaker
) -> None:
    """Process a webhook event on its own session; the request's session is already closed."""
    async with session_factory() as session:
        event = await session.get(IntegrationEvent, event_id)
        if not event:
            return
        try:
            await IntegrationOrchestrator(session).handle_event(event, pr_or_mr_id=pr_num)
        except Exception as e:
            logger.exception("Background orchestrator execution failed: %s", e)


async def _json_object(request: Request) -> dict:
    """The webhook body, which anyone can send, as a JSON object or a 400."""
    try:
        payload = await request.json()
    except Exception as cause:
        raise HTTPException(status_code=400, detail="Invalid JSON payload") from cause
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON payload")
    return payload


def _section(payload: dict, key: str) -> dict:
    value = payload.get(key)
    return value if isinstance(value, dict) else {}


async def _accept_event(
    repo: IntegrationRepository,
    integration: Integration,
    delivery_id: str,
    event_type: str,
    payload: dict,
    pr_num: int | None,
    background_tasks: BackgroundTasks,
) -> dict:
    existing = await repo.find_event(integration.id, delivery_id)
    if existing:
        return {"status": "duplicate", "event_id": str(existing.id), "delivery_id": delivery_id}

    event = await repo.create_event(
        integration_id=integration.id,
        provider_event_id=delivery_id,
        event_type=event_type,
        payload=payload,
    )
    session_factory = async_sessionmaker(repo.db.bind, expire_on_commit=False)
    background_tasks.add_task(_run_orchestrator_task, event.id, pr_num, session_factory)
    return {"status": "accepted", "event_id": str(event.id), "delivery_id": delivery_id}


# ---------------------------------------------------------------------------
# Webhook Endpoints
# ---------------------------------------------------------------------------

@router.post("/github/webhook")
async def github_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_hub_signature_256: str | None = Header(None, alias="X-Hub-Signature-256"),
    x_github_event: str | None = Header(None, alias="X-GitHub-Event"),
    x_github_delivery: str | None = Header(None, alias="X-GitHub-Delivery"),
    db: AsyncSession = Depends(get_session),
):
    """Receive and verify GitHub webhooks for PR automated continuous validation."""
    body_bytes = await request.body()
    payload = await _json_object(request)

    repo_info = _section(payload, "repository")
    repo_full_name = repo_info.get("full_name") or repo_info.get("name")
    if not repo_full_name:
        raise HTTPException(status_code=400, detail="Missing repository in payload")

    repo = IntegrationRepository(db)
    candidates = await repo.list_by_provider_and_repo("github", repo_full_name)
    if not candidates:
        raise HTTPException(status_code=404, detail=f"No integration registered for repository '{repo_full_name}'")

    integration = None
    for candidate in candidates:
        secret, _ = await repo.get_decrypted_secrets(candidate)
        if verify_github_signature(body_bytes, secret, x_hub_signature_256):
            integration = candidate
            break
    if integration is None:
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    if x_github_event != "pull_request":
        return {"status": "ignored", "reason": f"Event '{x_github_event}' is not pull_request"}

    action = payload.get("action")
    if action not in ("opened", "reopened", "synchronize"):
        return {"status": "ignored", "reason": f"Pull request action '{action}' is not tracked"}

    return await _accept_event(
        repo,
        integration,
        delivery_id=x_github_delivery or str(uuid.uuid4()),
        event_type=f"pull_request.{action}",
        payload=payload,
        pr_num=_section(payload, "pull_request").get("number"),
        background_tasks=background_tasks,
    )


@router.post("/gitlab/webhook")
async def gitlab_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_gitlab_token: str | None = Header(None, alias="X-Gitlab-Token"),
    x_gitlab_event: str | None = Header(None, alias="X-Gitlab-Event"),
    x_gitlab_event_uuid: str | None = Header(None, alias="X-Gitlab-Event-UUID"),
    db: AsyncSession = Depends(get_session),
):
    """Receive and verify GitLab webhooks for MR automated continuous validation."""
    payload = await _json_object(request)

    project_info = _section(payload, "project")
    project_id = str(project_info.get("id") or project_info.get("path_with_namespace") or "")
    if not project_id:
        raise HTTPException(status_code=400, detail="Missing project information in payload")

    repo = IntegrationRepository(db)
    candidates = await repo.list_by_provider_and_repo("gitlab", project_id)
    if project_info.get("path_with_namespace"):
        candidates += await repo.list_by_provider_and_repo("gitlab", project_info["path_with_namespace"])
    if not candidates:
        raise HTTPException(status_code=404, detail=f"No integration registered for project '{project_id}'")

    integration = None
    for candidate in candidates:
        secret, _ = await repo.get_decrypted_secrets(candidate)
        if verify_gitlab_token(x_gitlab_token, secret):
            integration = candidate
            break
    if integration is None:
        raise HTTPException(status_code=401, detail="Invalid GitLab webhook token")

    event_type = str(payload.get("event_type") or (x_gitlab_event or "").lower())
    if "merge_request" not in event_type and "merge request" not in event_type:
        return {"status": "ignored", "reason": "Event is not merge_request"}

    action = _section(payload, "object_attributes").get("action")
    if action not in ("open", "reopen", "update"):
        return {"status": "ignored", "reason": f"Merge request action '{action}' is not tracked"}

    return await _accept_event(
        repo,
        integration,
        delivery_id=x_gitlab_event_uuid or str(uuid.uuid4()),
        event_type=f"merge_request.{action}",
        payload=payload,
        pr_num=_section(payload, "object_attributes").get("iid"),
        background_tasks=background_tasks,
    )


# ---------------------------------------------------------------------------
# Project Integration Management
# ---------------------------------------------------------------------------

@project_integrations_router.post("/projects/{project_id}/integrations", status_code=status.HTTP_201_CREATED, response_model=IntegrationRead)
async def create_project_integration(
    project_id: str,
    data: IntegrationCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Connect a GitHub repository or GitLab project to a Kova project."""
    try:
        p_uuid = uuid.UUID(project_id)
    except ValueError as cause:
        raise HTTPException(status_code=400, detail="Invalid project ID") from cause

    proj_repo = ProjectRepository(db)
    project = await proj_repo.get_by_id(p_uuid)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.user_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You do not own this project")

    repo = IntegrationRepository(db)
    integration = await repo.create(
        project_id=p_uuid,
        provider=data.provider,
        provider_repo_id=data.provider_repo_id,
        webhook_secret=data.webhook_secret,
        access_token=data.access_token,
        provider_installation_id=data.provider_installation_id,
        default_branch=data.default_branch,
        kova_config_path=data.kova_config_path,
    )
    return integration


@project_integrations_router.get("/projects/{project_id}/integrations", response_model=list[IntegrationRead])
async def list_project_integrations(
    project_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """List all connected source control integrations for a project."""
    try:
        p_uuid = uuid.UUID(project_id)
    except ValueError as cause:
        raise HTTPException(status_code=400, detail="Invalid project ID") from cause

    proj_repo = ProjectRepository(db)
    project = await proj_repo.get_by_id(p_uuid)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.user_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You do not own this project")

    repo = IntegrationRepository(db)
    return await repo.list_by_project(p_uuid)


@project_integrations_router.delete("/projects/{project_id}/integrations/{integration_id}")
async def deactivate_project_integration(
    project_id: str,
    integration_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_session),
):
    """Deactivate a source control integration without erasing historic events."""
    try:
        p_uuid = uuid.UUID(project_id)
        i_uuid = uuid.UUID(integration_id)
    except ValueError as cause:
        raise HTTPException(status_code=400, detail="Invalid ID format") from cause

    proj_repo = ProjectRepository(db)
    project = await proj_repo.get_by_id(p_uuid)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if project.user_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden")

    repo = IntegrationRepository(db)
    integration = await repo.get_by_id(i_uuid)
    if not integration or integration.project_id != p_uuid:
        raise HTTPException(status_code=404, detail="Integration not found")

    deactivated = await repo.deactivate(i_uuid)
    return {"status": "deactivated", "success": deactivated}
