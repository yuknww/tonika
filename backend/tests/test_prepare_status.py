"""Юнит-тесты правила статуса подготовки песни (`compute_prep_status`) — без БД."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from app.models.enums import MaterialProgressStatus, SongPrepStatus
from app.models.prepare import EventSongPrepStatus
from app.schemas.material import MaterialWithProgressRead
from app.services.prepare_service import compute_prep_status


def _material(progress: str) -> MaterialWithProgressRead:
    return MaterialWithProgressRead(
        id=uuid.uuid4(),
        song_id=uuid.uuid4(),
        kind="note",
        title="Разбор",
        created_at=datetime.now(UTC),
        progress=progress,
    )


def _row(status: str, *, visited: bool) -> EventSongPrepStatus:
    return EventSongPrepStatus(status=status, visited_at=datetime.now(UTC) if visited else None)


def test_ready_is_sticky_regardless_of_materials() -> None:
    row = _row(SongPrepStatus.READY, visited=False)
    assert compute_prep_status([_material(MaterialProgressStatus.NOT_OPENED)], row) == "ready"


def test_untouched_materials_without_visit_is_not_started() -> None:
    materials = [_material(MaterialProgressStatus.NOT_OPENED)]
    assert compute_prep_status(materials, None) == SongPrepStatus.NOT_STARTED


def test_opened_material_means_in_progress() -> None:
    materials = [_material(MaterialProgressStatus.NOT_OPENED), _material("opened")]
    assert compute_prep_status(materials, None) == SongPrepStatus.IN_PROGRESS


def test_visit_alone_means_in_progress() -> None:
    row = _row(SongPrepStatus.NOT_STARTED, visited=True)
    assert compute_prep_status([], row) == SongPrepStatus.IN_PROGRESS
    assert compute_prep_status([_material(MaterialProgressStatus.NOT_OPENED)], row) == (
        SongPrepStatus.IN_PROGRESS
    )


def test_nothing_at_all_is_not_started() -> None:
    assert compute_prep_status([], None) == SongPrepStatus.NOT_STARTED
