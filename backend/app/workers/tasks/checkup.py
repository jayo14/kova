"""Background jobs for checkups."""

import asyncio
import uuid

from app.infrastructure.database.session import create_worker_engine, create_worker_session_factory
from app.modules.checks import service
from app.workers.celery_app import celery_app


async def _with_database(work):
    engine = create_worker_engine()
    try:
        return await work(create_worker_session_factory(engine))
    finally:
        await engine.dispose()


@celery_app.task(name="run_checkup")
def run_checkup(checkup_id: str) -> None:
    asyncio.run(_with_database(lambda factory: service.run(factory, uuid.UUID(checkup_id))))


@celery_app.task(name="start_due_checkups")
def start_due_checkups() -> int:
    async def work(factory):
        async with factory() as db:
            return await service.start_due_checkups(db)

    return asyncio.run(_with_database(work))
