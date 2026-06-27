"""Тесты DELETE служения: запрет прошедших, уведомления назначенным."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.telegram import TelegramUser
from app.models.enums import NotificationKind
from app.models.event import Event
from app.models.membership import Membership
from app.models.team import TeamRole
from app.notifications.queue import dequeue
from tests.conftest import FakeRedis

# ---------------------------------------------------------------------------
# Вспомогательные функции
# ---------------------------------------------------------------------------


def _make_fake_verify(telegram_id: str) -> TelegramUser:
    return TelegramUser(
        telegram_id=telegram_id,
        display_name=f"User {telegram_id}",
        username=None,
        avatar_url=None,
    )


@pytest.fixture(autouse=True)
def patch_verify_init_data(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: _make_fake_verify(init_data),
    )


async def login(client: AsyncClient, init_data: str) -> str:
    resp = await client.post("/api/v1/auth/telegram", json={"init_data": init_data})
    assert resp.status_code == 200, resp.text
    return str(resp.json()["access_token"])


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def create_team(client: AsyncClient, headers: dict[str, str], name: str) -> str:
    resp = await client.post("/api/v1/teams", json={"name": name}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


async def _owner_membership_id(db: AsyncSession, *, team_id: str) -> str:
    from sqlalchemy import select

    result = await db.execute(select(Membership).where(Membership.team_id == uuid.UUID(team_id)))
    membership = result.scalars().first()
    assert membership is not None
    return str(membership.id)


async def _a_team_role_id(db: AsyncSession, *, team_id: str) -> str:
    from sqlalchemy import select

    result = await db.execute(select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id)))
    role = result.scalars().first()
    assert role is not None
    return str(role.id)


async def _create_event(
    client: AsyncClient,
    headers: dict[str, str],
    team_id: str,
    *,
    service_in_hours: float = 72,
) -> str:
    service_dt = datetime.now(UTC) + timedelta(hours=service_in_hours)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={
            "title": "Воскресное служение",
            "service_datetime": service_dt.isoformat(),
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


# ---------------------------------------------------------------------------
# Тесты
# ---------------------------------------------------------------------------


async def test_cannot_delete_past_event(client: AsyncClient, db_session: AsyncSession) -> None:
    """Прошедшее служение нельзя удалить."""
    headers = auth_headers(await login(client, "owner_ed_past"))
    team_id = await create_team(client, headers, "Past delete team")
    event_id = await _create_event(client, headers, team_id, service_in_hours=72)

    event = await db_session.get(Event, uuid.UUID(event_id))
    assert event is not None
    event.service_datetime = datetime.now(UTC) - timedelta(hours=1)
    await db_session.commit()

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/events/{event_id}",
        headers=headers,
    )
    assert resp.status_code == 409


async def test_delete_future_event_without_assignments(
    client: AsyncClient, redis_fake: FakeRedis
) -> None:
    """Будущее служение без назначений удаляется без задач в очереди."""
    headers = auth_headers(await login(client, "owner_ed_empty"))
    team_id = await create_team(client, headers, "Empty delete team")
    event_id = await _create_event(client, headers, team_id)

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/events/{event_id}",
        headers=headers,
    )
    assert resp.status_code == 204, resp.text
    assert await redis_fake.llen("notify:tasks") == 0


async def test_delete_future_event_notifies_assignments(
    client: AsyncClient, db_session: AsyncSession, redis_fake: FakeRedis
) -> None:
    """Удаление служения с назначениями ставит event_cancelled в очередь."""
    headers = auth_headers(await login(client, "owner_ed_notify"))
    team_id = await create_team(client, headers, "Notify delete team")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id)

    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    await dequeue(redis_fake, block_seconds=0)

    resp = await client.delete(
        f"/api/v1/teams/{team_id}/events/{event_id}",
        headers=headers,
    )
    assert resp.status_code == 204, resp.text
    assert await redis_fake.llen("notify:tasks") == 1

    task = await dequeue(redis_fake, block_seconds=0)
    assert task is not None
    assert task["kind"] == NotificationKind.EVENT_CANCELLED
    assert task["event_title"] == "Воскресное служение"
    assert task["role_names"]

    event = await db_session.get(Event, uuid.UUID(event_id))
    assert event is None
