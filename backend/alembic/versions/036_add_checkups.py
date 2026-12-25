"""add watched apps, checkups and waitlist

Revision ID: 036
Revises: 035
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "036"
down_revision: Union[str, Sequence[str], None] = "035"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _timestamp(name: str, **kwargs) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), **kwargs)


def upgrade() -> None:
    json = postgresql.JSONB()
    op.create_table(
        "watched_apps",
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("allow_test_data", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("daily", sa.Boolean(), nullable=False, server_default="false"),
        _timestamp("next_run_at", nullable=True),
        _timestamp("created_at", server_default=sa.func.now()),
    )
    op.create_index("ix_watched_apps_user_id", "watched_apps", ["user_id"])
    op.create_index("ix_watched_apps_next_run_at", "watched_apps", ["next_run_at"])
    op.create_table(
        "checkups",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("trigger", sa.String(20), nullable=False),
        sa.Column("current_step", sa.String(255), nullable=True),
        sa.Column("results", json, nullable=False),
        sa.Column("screenshots", json, nullable=False),
        sa.Column("live_frame", sa.Text(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        _timestamp("created_at", server_default=sa.func.now()),
        _timestamp("finished_at", nullable=True),
    )
    op.create_index("ix_checkups_project_id_created_at", "checkups", ["project_id", "created_at"])
    op.create_table(
        "waitlist_entries",
        sa.Column("email", sa.String(255), primary_key=True),
        sa.Column("plan", sa.String(32), nullable=False),
        _timestamp("created_at", server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("waitlist_entries")
    op.drop_table("checkups")
    op.drop_table("watched_apps")
