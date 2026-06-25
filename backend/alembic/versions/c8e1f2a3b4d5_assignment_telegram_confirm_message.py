"""assignment telegram confirm message refs

Revision ID: c8e1f2a3b4d5
Revises: b4725435071e
Create Date: 2026-06-25 12:00:00.000000

"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "c8e1f2a3b4d5"
down_revision: str | None = "b4725435071e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "event_assignments",
        sa.Column("telegram_confirm_chat_id", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "event_assignments",
        sa.Column("telegram_confirm_message_id", sa.BigInteger(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("event_assignments", "telegram_confirm_message_id")
    op.drop_column("event_assignments", "telegram_confirm_chat_id")
