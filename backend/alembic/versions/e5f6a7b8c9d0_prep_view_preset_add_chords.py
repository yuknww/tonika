"""prep_view_preset: добавить значение chords (режим live «только аккорды»)

Revision ID: e5f6a7b8c9d0
Revises: d2e3f4a5b6c7
Create Date: 2026-07-02 22:40:00.000000

"""

from collections.abc import Sequence

from alembic import op

revision: str = "e5f6a7b8c9d0"
down_revision: str | None = "d2e3f4a5b6c7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("prep_view_preset", "membership_song_prefs", type_="check")
    op.create_check_constraint(
        "prep_view_preset",
        "membership_song_prefs",
        "prep_view_preset IN ('full', 'lyrics', 'chords', 'structure')",
    )


def downgrade() -> None:
    op.drop_constraint("prep_view_preset", "membership_song_prefs", type_="check")
    op.create_check_constraint(
        "prep_view_preset",
        "membership_song_prefs",
        "prep_view_preset IN ('full', 'lyrics', 'structure')",
    )
