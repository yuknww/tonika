"""Интеграционные тесты Этапа 3: уведомления, экран лидера, саундчек/репетиция.

Отправка в Telegram замокана (`app.bot.sender`), поэтому сети нет.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.bot.sender import SentMessage
from app.core.telegram import TelegramUser
from app.models.enums import MembershipRoleKind
from app.models.event import EventAssignment
from app.models.membership import Membership, MembershipRole
from app.models.team import TeamRole
from app.notifications import dispatch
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
    """init_data используется напрямую как telegram_id."""
    monkeypatch.setattr(
        "app.services.auth_service.verify_init_data",
        lambda init_data, *, bot_token, max_age_seconds=86400: _make_fake_verify(init_data),
    )


class SentRecorder:
    """Записывает вызовы отправки сообщений вместо реального Telegram."""

    def __init__(self) -> None:
        self.dms: list[dict[str, object]] = []
        self.edits: list[dict[str, object]] = []
        self.channels: list[dict[str, object]] = []
        self._next_message_id = 1


@pytest.fixture
def sent(monkeypatch: pytest.MonkeyPatch) -> SentRecorder:
    """Мокает app.bot.sender, записывая отправленные сообщения."""
    recorder = SentRecorder()

    async def fake_dm(bot, *, chat_id, text, keyboard=None):  # type: ignore[no-untyped-def]
        message_id = recorder._next_message_id
        recorder._next_message_id += 1
        recorder.dms.append({"chat_id": chat_id, "text": text, "keyboard": keyboard})
        return SentMessage(chat_id=str(chat_id), message_id=message_id)

    async def fake_edit(bot, *, chat_id, message_id, text, keyboard=None):  # type: ignore[no-untyped-def]
        recorder.edits.append(
            {"chat_id": chat_id, "message_id": message_id, "text": text, "keyboard": keyboard}
        )
        return True

    async def fake_channel(bot, *, chat_id, text, keyboard=None):  # type: ignore[no-untyped-def]
        recorder.channels.append({"chat_id": chat_id, "text": text, "keyboard": keyboard})
        return True

    monkeypatch.setattr("app.bot.sender.send_dm", fake_dm)
    monkeypatch.setattr("app.bot.sender.edit_dm", fake_edit)
    monkeypatch.setattr("app.bot.sender.send_to_channel", fake_channel)
    return recorder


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
    result = await db.execute(select(Membership).where(Membership.team_id == uuid.UUID(team_id)))
    membership = result.scalars().first()
    assert membership is not None
    return str(membership.id)


async def _a_team_role_id(db: AsyncSession, *, team_id: str) -> str:
    result = await db.execute(select(TeamRole).where(TeamRole.team_id == uuid.UUID(team_id)))
    role = result.scalars().first()
    assert role is not None
    return str(role.id)


async def _add_membership_role(
    db: AsyncSession,
    *,
    membership_id: str,
    team_role_id: str,
    can_substitute: bool = True,
    is_available: bool = True,
) -> None:
    db.add(
        MembershipRole(
            membership_id=uuid.UUID(membership_id),
            team_role_id=uuid.UUID(team_role_id),
            kind=MembershipRoleKind.PRIMARY,
            can_substitute=can_substitute,
            is_available=is_available,
        )
    )
    await db.commit()


async def _invite_member(
    client: AsyncClient, owner_headers: dict[str, str], team_id: str, init_data: str
) -> dict[str, str]:
    invite_resp = await client.post(
        f"/api/v1/teams/{team_id}/invites",
        json={"access_level": "member", "is_multi_use": True},
        headers=owner_headers,
    )
    token = invite_resp.json()["token"]
    member_headers = auth_headers(await login(client, init_data))
    await client.post(f"/api/v1/invites/{token}/accept", headers=member_headers)
    return member_headers


async def _create_event(
    client: AsyncClient,
    headers: dict[str, str],
    team_id: str,
    *,
    service_in_hours: float = 72,
    soundcheck: bool = False,
) -> str:
    service_dt = datetime.now(UTC) + timedelta(hours=service_in_hours)
    body: dict[str, object] = {
        "title": "Воскресное служение",
        "service_datetime": service_dt.isoformat(),
    }
    if soundcheck:
        body["soundcheck_datetime"] = (service_dt - timedelta(hours=1)).isoformat()
    resp = await client.post(f"/api/v1/teams/{team_id}/events", json=body, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["id"])


# ---------------------------------------------------------------------------
# Саундчек и репетиция (репетиция — отдельное событие, связанное со служением)
# ---------------------------------------------------------------------------


async def test_soundcheck_field_stored(client: AsyncClient) -> None:
    """Служение хранит и отдаёт саундчек (информационное поле в день служения)."""
    headers = auth_headers(await login(client, "owner_sc"))
    team_id = await create_team(client, headers, "Команда саундчека")
    event_id = await _create_event(client, headers, team_id, soundcheck=True)

    resp = await client.get(f"/api/v1/teams/{team_id}/events/{event_id}", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["soundcheck_datetime"] is not None
    assert data["service_event_id"] is None


async def test_rehearsal_linked_to_service(client: AsyncClient) -> None:
    """Репетиция создаётся как отдельное событие со ссылкой на служение."""
    headers = auth_headers(await login(client, "owner_reh"))
    team_id = await create_team(client, headers, "Команда репетиции")
    service_id = await _create_event(client, headers, team_id, soundcheck=True)

    reh_dt = datetime.now(UTC) + timedelta(hours=48)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={
            "title": "Репетиция",
            "type": "rehearsal",
            "service_event_id": service_id,
            "service_datetime": reh_dt.isoformat(),
            "location": "Репетиционная",
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["type"] == "rehearsal"
    assert data["service_event_id"] == service_id


async def test_rehearsal_requires_service_event_id(client: AsyncClient) -> None:
    """Репетиция без ссылки на служение отклоняется (409)."""
    headers = auth_headers(await login(client, "owner_reh_err"))
    team_id = await create_team(client, headers, "Команда без ссылки")
    reh_dt = datetime.now(UTC) + timedelta(hours=48)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={
            "title": "Репетиция",
            "type": "rehearsal",
            "service_datetime": reh_dt.isoformat(),
        },
        headers=headers,
    )
    assert resp.status_code == 409, resp.text


async def test_service_cannot_have_service_event_id(client: AsyncClient) -> None:
    """Служению нельзя задать service_event_id (409)."""
    headers = auth_headers(await login(client, "owner_svc_link"))
    team_id = await create_team(client, headers, "Команда служения")
    service_id = await _create_event(client, headers, team_id)
    other_dt = datetime.now(UTC) + timedelta(hours=72)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events",
        json={
            "title": "Ещё служение",
            "type": "service",
            "service_event_id": service_id,
            "service_datetime": other_dt.isoformat(),
        },
        headers=headers,
    )
    assert resp.status_code == 409, resp.text


async def test_series_with_soundcheck_offsets(
    client: AsyncClient,
) -> None:
    """Серия проставляет саундчек по сдвигу."""
    headers = auth_headers(await login(client, "owner_series_sc"))
    team_id = await create_team(client, headers, "Серия саундчека")
    first_dt = datetime.now(UTC) + timedelta(days=1)
    resp = await client.post(
        f"/api/v1/teams/{team_id}/events/series",
        json={
            "title": "Спевка",
            "first_service_datetime": first_dt.isoformat(),
            "interval_days": 7,
            "count": 2,
            "soundcheck_offset_minutes": -60,
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    events = resp.json()
    assert len(events) == 2
    for e in events:
        assert e["soundcheck_datetime"] is not None


# ---------------------------------------------------------------------------
# Экран лидера
# ---------------------------------------------------------------------------


async def test_members_list(client: AsyncClient, db_session: AsyncSession) -> None:
    """Список участников отдаёт функции и last_served_at."""
    owner_headers = auth_headers(await login(client, "owner_members"))
    team_id = await create_team(client, owner_headers, "Команда участников")
    await _invite_member(client, owner_headers, team_id, "member_members")

    resp = await client.get(f"/api/v1/teams/{team_id}/members", headers=owner_headers)
    assert resp.status_code == 200, resp.text
    members = resp.json()
    assert len(members) == 2
    for m in members:
        assert "last_served_at" in m
        assert "roles" in m


async def test_coverage_and_substitutes(client: AsyncClient, db_session: AsyncSession) -> None:
    """Сводка явки считает статусы/функции; замены показывают свободных."""
    owner_headers = auth_headers(await login(client, "owner_cov"))
    team_id = await create_team(client, owner_headers, "Команда явки")
    await _invite_member(client, owner_headers, team_id, "member_cov")

    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)

    # Второй участник (member) с доступной функцией для замены.
    result = await db_session.execute(
        select(Membership).where(Membership.team_id == uuid.UUID(team_id))
    )
    memberships = result.scalars().all()
    member_mid = next(str(m.id) for m in memberships if str(m.id) != owner_mid)
    await _add_membership_role(db_session, membership_id=member_mid, team_role_id=role_id)

    event_id = await _create_event(client, owner_headers, team_id)

    # Назначаем владельца на роль и подтверждаем.
    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=owner_headers,
    )
    assignment_id = assign.json()["id"]
    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=owner_headers,
    )

    cov = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/coverage", headers=owner_headers
    )
    assert cov.status_code == 200, cov.text
    data = cov.json()
    assert data["counts"]["confirmed"] == 1
    assert any(r["is_closed"] for r in data["roles"])

    subs = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/substitutes",
        headers=owner_headers,
    )
    assert subs.status_code == 200, subs.text
    sub_ids = [s["membership_id"] for s in subs.json()]
    assert member_mid in sub_ids  # свободен и не назначен
    assert owner_mid not in sub_ids  # уже назначен


async def test_member_cannot_see_coverage(client: AsyncClient) -> None:
    """Обычный участник не имеет доступа к сводке явки (403)."""
    owner_headers = auth_headers(await login(client, "owner_cov_perm"))
    team_id = await create_team(client, owner_headers, "Команда прав явки")
    member_headers = await _invite_member(client, owner_headers, team_id, "member_cov_perm")
    event_id = await _create_event(client, owner_headers, team_id)
    resp = await client.get(
        f"/api/v1/teams/{team_id}/events/{event_id}/coverage", headers=member_headers
    )
    assert resp.status_code == 403, resp.text


# ---------------------------------------------------------------------------
# Личные настройки уведомлений
# ---------------------------------------------------------------------------


async def test_notification_preferences(client: AsyncClient) -> None:
    """PUT и GET личных настроек уведомлений."""
    headers = auth_headers(await login(client, "owner_prefs"))
    put = await client.put(
        "/api/v1/me/notification-preferences",
        json={"items": [{"kind": "day_before", "via_telegram": False}]},
        headers=headers,
    )
    assert put.status_code == 200, put.text
    prefs = put.json()
    assert any(p["kind"] == "day_before" and p["via_telegram"] is False for p in prefs)

    get = await client.get("/api/v1/me/notification-preferences", headers=headers)
    assert get.status_code == 200
    assert len(get.json()) == 1


async def test_invalid_preference_kind(client: AsyncClient) -> None:
    """Недопустимый тип настройки отклоняется (422)."""
    headers = auth_headers(await login(client, "owner_prefs_bad"))
    resp = await client.put(
        "/api/v1/me/notification-preferences",
        json={"items": [{"kind": "totally_invalid"}]},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text


# ---------------------------------------------------------------------------
# Каналы уведомлений
# ---------------------------------------------------------------------------


async def test_channel_link_code_and_email(client: AsyncClient, redis_fake: FakeRedis) -> None:
    """telegram_chat возвращает код привязки; email создаёт канал сразу."""
    headers = auth_headers(await login(client, "owner_chan"))
    team_id = await create_team(client, headers, "Команда каналов")

    tg = await client.post(
        f"/api/v1/teams/{team_id}/notification-channels",
        json={"type": "telegram_chat"},
        headers=headers,
    )
    assert tg.status_code == 201, tg.text
    code = tg.json()["link_code"]
    assert code
    assert await redis_fake.get(f"linkcode:{code}") == team_id

    email = await client.post(
        f"/api/v1/teams/{team_id}/notification-channels",
        json={"type": "email", "target": "team@example.com"},
        headers=headers,
    )
    assert email.status_code == 201, email.text
    channel_id = email.json()["channel"]["id"]

    listing = await client.get(f"/api/v1/teams/{team_id}/notification-channels", headers=headers)
    assert listing.status_code == 200
    assert len(listing.json()) == 1  # только email (telegram ещё не привязан)

    delete = await client.delete(
        f"/api/v1/teams/{team_id}/notification-channels/{channel_id}",
        headers=headers,
    )
    assert delete.status_code == 204


# ---------------------------------------------------------------------------
# Очередь и отправка
# ---------------------------------------------------------------------------


async def test_assignment_created_enqueues_and_sends(
    client: AsyncClient, db_session: AsyncSession, redis_fake: FakeRedis, sent: SentRecorder
) -> None:
    """Назначение кладёт задачу в очередь; воркер отправляет ЛС участнику."""
    headers = auth_headers(await login(client, "owner_notify"))
    team_id = await create_team(client, headers, "Команда уведомлений")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id)

    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    assert await redis_fake.llen("notify:tasks") == 1

    task = await dequeue(redis_fake, block_seconds=0)
    assert task is not None
    await dispatch.process_task(task, db=db_session, bot=None, redis=redis_fake)  # type: ignore[arg-type]

    assert len(sent.dms) == 1
    assert sent.dms[0]["chat_id"] == "owner_notify"

    assignment = await db_session.scalar(
        select(EventAssignment).where(EventAssignment.id == uuid.UUID(task["assignment_id"]))
    )
    assert assignment is not None
    assert assignment.telegram_confirm_chat_id == "owner_notify"
    assert assignment.telegram_confirm_message_id == 1


async def test_status_patch_enqueues_assignment_status_sync(
    client: AsyncClient, db_session: AsyncSession, redis_fake: FakeRedis
) -> None:
    """PATCH status ставит задачу синхронизации Telegram-сообщения."""
    headers = auth_headers(await login(client, "owner_sync"))
    team_id = await create_team(client, headers, "Команда sync")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id)

    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    assignment_id = assign.json()["id"]
    await dequeue(redis_fake, block_seconds=0)

    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=headers,
    )
    task = await dequeue(redis_fake, block_seconds=0)
    assert task is not None
    assert task["kind"] == "assignment_status_sync"
    assert task["assignment_id"] == assignment_id


async def test_sync_assignment_status_edits_telegram_message(
    client: AsyncClient, db_session: AsyncSession, redis_fake: FakeRedis, sent: SentRecorder
) -> None:
    """Воркер редактирует Telegram-сообщение на квитанцию после ответа в app."""
    headers = auth_headers(await login(client, "owner_edit"))
    team_id = await create_team(client, headers, "Команда edit")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id)

    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    assignment_id = assign.json()["id"]

    created_task = await dequeue(redis_fake, block_seconds=0)
    assert created_task is not None
    await dispatch.process_task(
        created_task,
        db=db_session,
        bot=None,
        redis=redis_fake,  # type: ignore[arg-type]
    )

    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=headers,
    )
    sync_task = await dequeue(redis_fake, block_seconds=0)
    assert sync_task is not None
    assert sync_task["kind"] == "assignment_status_sync"
    await dispatch.process_task(
        sync_task,
        db=db_session,
        bot=None,
        redis=redis_fake,  # type: ignore[arg-type]
    )

    assert len(sent.edits) == 1
    assert sent.edits[0]["chat_id"] == "owner_edit"
    assert sent.edits[0]["message_id"] == 1
    assert "подтвердил" in str(sent.edits[0]["text"]).lower()


async def test_status_withdrawn_enqueues(
    client: AsyncClient, db_session: AsyncSession, redis_fake: FakeRedis
) -> None:
    """Откат согласия (confirmed→declined) ставит задачу уведомить лидера."""
    headers = auth_headers(await login(client, "owner_withdraw"))
    team_id = await create_team(client, headers, "Команда отката")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id)

    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    assignment_id = assign.json()["id"]
    # очищаем очередь от assignment_created
    await dequeue(redis_fake, block_seconds=0)

    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=headers,
    )
    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "declined", "comment": "заболел"},
        headers=headers,
    )
    kinds: list[str] = []
    while True:
        task = await dequeue(redis_fake, block_seconds=0)
        if task is None:
            break
        kinds.append(str(task["kind"]))
    assert "assignment_withdrawn" in kinds


async def test_remind_unconfirmed_endpoint(
    client: AsyncClient, db_session: AsyncSession, redis_fake: FakeRedis, sent: SentRecorder
) -> None:
    """remind-unconfirmed ставит задачу; воркер шлёт напоминание не ответившим."""
    headers = auth_headers(await login(client, "owner_remind"))
    team_id = await create_team(client, headers, "Команда напоминаний")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id)

    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    await dequeue(redis_fake, block_seconds=0)  # убираем assignment_created

    resp = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/remind-unconfirmed",
        headers=headers,
    )
    assert resp.status_code == 202, resp.text

    task = await dequeue(redis_fake, block_seconds=0)
    assert task is not None
    await dispatch.process_task(task, db=db_session, bot=None, redis=redis_fake)  # type: ignore[arg-type]
    assert len(sent.dms) == 1  # owner ещё pending


# ---------------------------------------------------------------------------
# Планировщик напоминаний
# ---------------------------------------------------------------------------


async def test_scan_day_before_idempotent(
    client: AsyncClient, db_session: AsyncSession, sent: SentRecorder
) -> None:
    """Напоминание за день отправляется один раз (идемпотентно)."""
    headers = auth_headers(await login(client, "owner_dayb"))
    team_id = await create_team(client, headers, "Команда дня")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    event_id = await _create_event(client, headers, team_id, service_in_hours=12)
    await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )

    now = datetime.now(UTC)
    await dispatch.scan_day_before(db_session, None, now=now)  # type: ignore[arg-type]
    assert len(sent.dms) == 1
    await dispatch.scan_day_before(db_session, None, now=now)  # type: ignore[arg-type]
    assert len(sent.dms) == 1  # повторно не шлём


async def test_scan_last_served(client: AsyncClient, db_session: AsyncSession) -> None:
    """После прошедшего служения подтверждённым проставляется last_served_at."""
    headers = auth_headers(await login(client, "owner_served"))
    team_id = await create_team(client, headers, "Команда служения")
    role_id = await _a_team_role_id(db_session, team_id=team_id)
    owner_mid = await _owner_membership_id(db_session, team_id=team_id)
    # Событие в прошлом (на 1 час назад).
    event_id = await _create_event(client, headers, team_id, service_in_hours=-1)
    assign = await client.post(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments",
        json={"membership_id": owner_mid, "team_role_ids": [role_id]},
        headers=headers,
    )
    assignment_id = assign.json()["id"]
    await client.patch(
        f"/api/v1/teams/{team_id}/events/{event_id}/assignments/{assignment_id}/status",
        json={"status": "confirmed"},
        headers=headers,
    )

    await dispatch.scan_last_served(db_session, now=datetime.now(UTC))

    membership = await db_session.get(Membership, uuid.UUID(owner_mid))
    assert membership is not None
    await db_session.refresh(membership)
    assert membership.last_served_at is not None
