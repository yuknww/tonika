"""events.service_event_id — репетиция как отдельное событие, связанное со служением

Revision ID: c1d2e3f4a5b6
Revises: b3c4d5e6f7a8
Create Date: 2026-07-01 19:00:00.000000

Добавляет self-FK `service_event_id` (репетиция → служение) и мигрирует
существующие значения `rehearsal_datetime`: для каждого служения с заданной
репетицией создаёт отдельное событие `type='rehearsal'`, связанное со служением,
после чего обнуляет `rehearsal_datetime`. Колонку `rehearsal_datetime` не удаляем
(недеструктивно) — дроп отдельной миграцией позже.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c1d2e3f4a5b6"
down_revision: str | None = "b3c4d5e6f7a8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("events", sa.Column("service_event_id", sa.Uuid(), nullable=True))
    op.create_index("ix_events_service_event_id", "events", ["service_event_id"])
    op.create_foreign_key(
        "fk_events_service_event_id",
        "events",
        "events",
        ["service_event_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Бэкфилл: старые значения rehearsal_datetime → связанные события-репетиции.
    op.execute(
        sa.text(
            """
            INSERT INTO events (
                id, team_id, service_event_id, title, type,
                service_datetime, soundcheck_datetime, rehearsal_datetime,
                location, notes, created_by, created_at
            )
            SELECT
                gen_random_uuid(), s.team_id, s.id, 'Репетиция', 'rehearsal',
                s.rehearsal_datetime, NULL, NULL,
                s.location, NULL, s.created_by, now()
            FROM events AS s
            WHERE s.rehearsal_datetime IS NOT NULL
              AND (s.type IS NULL OR s.type <> 'rehearsal')
            """
        )
    )
    # Переносим назначения служения на созданную репетицию (тот же состав и статусы),
    # чтобы участники видели репетицию в «Моей неделе», pending и напоминаниях.
    op.execute(
        sa.text(
            """
            INSERT INTO event_assignments (
                id, event_id, membership_id, status, comment, responded_at, created_by, created_at
            )
            SELECT
                gen_random_uuid(), r.id, a.membership_id, a.status, NULL, a.responded_at,
                a.created_by, now()
            FROM events AS r
            JOIN event_assignments AS a ON a.event_id = r.service_event_id
            WHERE r.type = 'rehearsal' AND r.title = 'Репетиция' AND r.service_event_id IS NOT NULL
            """
        )
    )
    # Копируем функции (event_role) участников на репетицию по паре (репетиция, membership).
    op.execute(
        sa.text(
            """
            INSERT INTO event_assignment_roles (id, assignment_id, team_role_id)
            SELECT gen_random_uuid(), ra.id, ar.team_role_id
            FROM event_assignments AS ra
            JOIN events AS r
              ON r.id = ra.event_id
             AND r.type = 'rehearsal' AND r.title = 'Репетиция' AND r.service_event_id IS NOT NULL
            JOIN event_assignments AS a
              ON a.event_id = r.service_event_id AND a.membership_id = ra.membership_id
            JOIN event_assignment_roles AS ar ON ar.assignment_id = a.id
            """
        )
    )
    op.execute(
        sa.text(
            "UPDATE events SET rehearsal_datetime = NULL "
            "WHERE rehearsal_datetime IS NOT NULL AND (type IS NULL OR type <> 'rehearsal')"
        )
    )


def downgrade() -> None:
    # Возвращаем время репетиции обратно в служение (детерминированно — самая ранняя
    # из связанных репетиций) и удаляем события-репетиции. Модель старой схемы хранит
    # одну репетицию на служение, поэтому лишние связанные репетиции при откате теряются.
    op.execute(
        sa.text(
            """
            UPDATE events AS s
            SET rehearsal_datetime = sub.min_dt
            FROM (
                SELECT service_event_id, MIN(service_datetime) AS min_dt
                FROM events
                WHERE type = 'rehearsal' AND service_event_id IS NOT NULL
                GROUP BY service_event_id
            ) AS sub
            WHERE sub.service_event_id = s.id
            """
        )
    )
    # Назначения и функции репетиций удаляются каскадом вместе с событиями.
    op.execute(
        sa.text("DELETE FROM events WHERE type = 'rehearsal' AND service_event_id IS NOT NULL")
    )

    op.drop_constraint("fk_events_service_event_id", "events", type_="foreignkey")
    op.drop_index("ix_events_service_event_id", table_name="events")
    op.drop_column("events", "service_event_id")
