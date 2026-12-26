"""add the ownership tag token to watched apps

Revision ID: 037
Revises: 036
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "037"
down_revision: Union[str, Sequence[str], None] = "036"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("watched_apps", sa.Column("verify_token", sa.String(64), nullable=True))


def downgrade() -> None:
    op.drop_column("watched_apps", "verify_token")
