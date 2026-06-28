"""team_roles: partial unique name for active roles

Revision ID: e1f2a3b4c5d6
Revises: c8e1f2a3b4d5
Create Date: 2026-06-28 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e1f2a3b4c5d6"
down_revision: str | None = "c8e1f2a3b4d5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("team_id_name", "team_roles", type_="unique")
    op.create_index(
        "uq_team_roles_team_id_name_active",
        "team_roles",
        ["team_id", "name"],
        unique=True,
        postgresql_where=sa.text("archived_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_team_roles_team_id_name_active", table_name="team_roles")
    op.create_unique_constraint("team_id_name", "team_roles", ["team_id", "name"])
