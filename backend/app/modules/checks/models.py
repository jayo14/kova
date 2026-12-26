import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base, JSONCompat


class WatchedApp(Base):
    """A project the owner pasted in, with how Kova may check it."""

    __tablename__ = "watched_apps"
    __table_args__ = (Index("ix_watched_apps_next_run_at", "next_run_at"),)

    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    allow_test_data: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    # Proof of ownership: the owner puts this on their home page.
    verify_token: Mapped[str | None] = mapped_column(String(64), nullable=True)
    daily: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Checkup(Base):
    __tablename__ = "checkups"
    __table_args__ = (Index("ix_checkups_project_id_created_at", "project_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="queued")
    trigger: Mapped[str] = mapped_column(String(20), nullable=False, default="manual")
    current_step: Mapped[str | None] = mapped_column(String(255), nullable=True)
    results: Mapped[list] = mapped_column(JSONCompat, nullable=False, default=list)
    # Masked JPEGs as base64, so a new install needs no object storage.
    screenshots: Mapped[dict] = mapped_column(JSONCompat, nullable=False, default=dict)
    live_frame: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class WaitlistEntry(Base):
    __tablename__ = "waitlist_entries"

    email: Mapped[str] = mapped_column(String(255), primary_key=True)
    plan: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
