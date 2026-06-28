"""drop setlist_items.leader_membership_id

Revision ID: a1b2c3d4e5f6
Revises: f7a8b9c0d1e2
Create Date: 2026-06-28 23:40:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: str | None = "f7a8b9c0d1e2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(
        "fk_setlist_items_leader_membership_id_memberships",
        "setlist_items",
        type_="foreignkey",
    )
    op.drop_column("setlist_items", "leader_membership_id")


def downgrade() -> None:
    op.add_column(
        "setlist_items",
        sa.Column("leader_membership_id", sa.Uuid(), nullable=True),
    )
    op.create_foreign_key(
        "fk_setlist_items_leader_membership_id_memberships",
        "setlist_items",
        "memberships",
        ["leader_membership_id"],
        ["id"],
        ondelete="SET NULL",
    )
