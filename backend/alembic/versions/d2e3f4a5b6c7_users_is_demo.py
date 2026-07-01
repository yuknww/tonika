"""users.is_demo — флаг одноразового демо-гостя

Revision ID: d2e3f4a5b6c7
Revises: c1d2e3f4a5b6
Create Date: 2026-07-01 19:45:00.000000

Добавляет булев флаг `is_demo` на пользователей. Демо-гости создаются эндпоинтом
`/auth/demo-login` и удаляются планировщиком воркера по TTL. Значение по умолчанию
`false` — существующие пользователи остаются обычными.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d2e3f4a5b6c7"
down_revision: str | None = "c1d2e3f4a5b6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.create_index("ix_users_is_demo", "users", ["is_demo"])


def downgrade() -> None:
    op.drop_index("ix_users_is_demo", table_name="users")
    op.drop_column("users", "is_demo")
