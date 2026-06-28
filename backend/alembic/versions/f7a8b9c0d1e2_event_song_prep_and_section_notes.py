"""event_song_prep_status, membership_song_prefs, membership_song_section_notes

Revision ID: f7a8b9c0d1e2
Revises: e1f2a3b4c5d6
Create Date: 2026-06-28 14:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f7a8b9c0d1e2"
down_revision: str | None = "e1f2a3b4c5d6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "membership_song_prefs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("membership_id", sa.Uuid(), nullable=False),
        sa.Column("song_id", sa.Uuid(), nullable=False),
        sa.Column("prep_view_preset", sa.String(length=20), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "prep_view_preset IN ('full', 'lyrics', 'structure')",
            name="prep_view_preset",
        ),
        sa.ForeignKeyConstraint(["membership_id"], ["memberships.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["song_id"], ["songs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("membership_id", "song_id", name="membership_song"),
    )
    op.create_index(
        "ix_membership_song_prefs_song_id",
        "membership_song_prefs",
        ["song_id"],
        unique=False,
    )

    op.create_table(
        "event_song_prep_status",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("membership_id", sa.Uuid(), nullable=False),
        sa.Column("event_id", sa.Uuid(), nullable=False),
        sa.Column("song_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("visited_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('ready', 'in_progress', 'not_started')",
            name="status",
        ),
        sa.ForeignKeyConstraint(["membership_id"], ["memberships.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["song_id"], ["songs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("membership_id", "event_id", "song_id", name="membership_event_song"),
    )
    op.create_index(
        "ix_event_song_prep_status_event_id",
        "event_song_prep_status",
        ["event_id"],
        unique=False,
    )

    op.create_table(
        "membership_song_section_notes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("membership_id", sa.Uuid(), nullable=False),
        sa.Column("song_id", sa.Uuid(), nullable=False),
        sa.Column("section_index", sa.Integer(), nullable=False),
        sa.Column("section_title", sa.String(length=200), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["membership_id"], ["memberships.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["song_id"], ["songs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "membership_id",
            "song_id",
            "section_index",
            name="membership_song_section",
        ),
    )
    op.create_index(
        "ix_membership_song_section_notes_song_id",
        "membership_song_section_notes",
        ["song_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_membership_song_section_notes_song_id", table_name="membership_song_section_notes")
    op.drop_table("membership_song_section_notes")
    op.drop_index("ix_event_song_prep_status_event_id", table_name="event_song_prep_status")
    op.drop_table("event_song_prep_status")
    op.drop_index("ix_membership_song_prefs_song_id", table_name="membership_song_prefs")
    op.drop_table("membership_song_prefs")
