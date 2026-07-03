"""Тесты групповых напоминаний планировщика."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import EventType, NotificationKind
from app.models.event import Event
from app.notifications import dispatch


@pytest.mark.asyncio
async def test_scan_day_before_sends_group_once(monkeypatch: pytest.MonkeyPatch) -> None:
    """Групповое «завтра служение» уходит один раз при наличии канала."""
    team_id = uuid.uuid4()
    event_id = uuid.uuid4()
    now = datetime.now(UTC)
    event = Event(
        id=event_id,
        team_id=team_id,
        title="Воскресное служение",
        type=EventType.SERVICE,
        service_datetime=now + timedelta(hours=20),
        location="Церковь",
    )

    db = AsyncMock(spec=AsyncSession)
    bot = MagicMock()

    list_events = AsyncMock(return_value=[event])
    list_assignments = AsyncMock(return_value=[])
    log_exists = AsyncMock(return_value=False)
    list_channels = AsyncMock(return_value=[MagicMock(target="-100123", is_enabled=True)])
    record_log = AsyncMock()
    list_song_titles = AsyncMock(return_value=["Славь", "Хвала"])

    monkeypatch.setattr(dispatch.event_repo, "list_events_with_service_between", list_events)
    monkeypatch.setattr(dispatch.event_repo, "list_assignments_with_members", list_assignments)
    monkeypatch.setattr(dispatch.notification_repo, "log_exists", log_exists)
    monkeypatch.setattr(dispatch.notification_repo, "list_enabled_channels", list_channels)
    monkeypatch.setattr(dispatch.notification_repo, "record_log", record_log)
    monkeypatch.setattr(dispatch.setlist_repo, "list_song_titles", list_song_titles)

    send_channel = AsyncMock(return_value=True)
    monkeypatch.setattr(dispatch.sender, "send_to_channel", send_channel)

    await dispatch.scan_day_before(db, bot, now=now)

    send_channel.assert_awaited_once()
    call_kwargs = send_channel.await_args.kwargs
    assert "Завтра служение" in call_kwargs["text"]
    assert "Славь" in call_kwargs["text"]
    assert call_kwargs["keyboard"] is not None
    record_log.assert_awaited()
    logged_kind = record_log.await_args.kwargs["kind"]
    assert logged_kind == NotificationKind.GROUP_DAY_BEFORE


@pytest.mark.asyncio
async def test_scan_day_before_skips_duplicate_group(monkeypatch: pytest.MonkeyPatch) -> None:
    """Повторный проход не шлёт групповое напоминание второй раз."""
    team_id = uuid.uuid4()
    event_id = uuid.uuid4()
    now = datetime.now(UTC)
    event = Event(
        id=event_id,
        team_id=team_id,
        title="Репетиция",
        type=EventType.REHEARSAL,
        service_datetime=now + timedelta(hours=20),
    )

    db = AsyncMock(spec=AsyncSession)
    bot = MagicMock()

    monkeypatch.setattr(
        dispatch.event_repo,
        "list_events_with_service_between",
        AsyncMock(return_value=[event]),
    )
    monkeypatch.setattr(
        dispatch.event_repo,
        "list_assignments_with_members",
        AsyncMock(return_value=[]),
    )

    async def log_exists_side_effect(_db: object, **kwargs: object) -> bool:
        return kwargs.get("kind") == NotificationKind.GROUP_DAY_BEFORE

    monkeypatch.setattr(dispatch.notification_repo, "log_exists", log_exists_side_effect)
    monkeypatch.setattr(
        dispatch.notification_repo,
        "list_enabled_channels",
        AsyncMock(return_value=[MagicMock(target="-100123")]),
    )

    send_channel = AsyncMock(return_value=True)
    monkeypatch.setattr(dispatch.sender, "send_to_channel", send_channel)

    await dispatch.scan_day_before(db, bot, now=now)

    send_channel.assert_not_awaited()
