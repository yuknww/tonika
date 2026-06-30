"""Тесты enforcement и анти-абуза при даунгрейде тарифа.

Покрывают: лимит команд (max_teams), блокировку «лишних» песен и участников,
понижение лидеров сверх лимита модераторов и скрытие файлов на Free.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import PermissionDeniedError
from app.core.telegram import TelegramUser
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.repositories import file_repo, team_repo, user_repo
from app.services import billing_service
from app.services.file_service import FileService
from tests.test_stage1_flow import auth_headers, create_team, login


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


@pytest.fixture(autouse=True)
def _enforce_billing(monkeypatch: pytest.MonkeyPatch):
    """Все тесты файла идут с включённым enforcement."""
    monkeypatch.setenv("BILLING_ENFORCED", "true")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


async def _set_plan(db: AsyncSession, *, team_id: str, plan: str) -> uuid.UUID:
    """Меняет тариф владельца команды напрямую в БД (как ручная смена плана)."""
    team = await team_repo.get_by_id(db, team_id=uuid.UUID(team_id))
    assert team is not None
    sub = await user_repo.get_subscription_by_owner(db, owner_user_id=team.owner_user_id)
    assert sub is not None
    sub.plan = plan
    await db.commit()
    return team.owner_user_id


@pytest.mark.asyncio
async def test_max_teams_blocks_second_team_on_free(client: AsyncClient) -> None:
    """На Free владелец не может создать вторую команду (max_teams=1)."""
    headers = auth_headers(await login(client, "owner_two_teams"))
    await create_team(client, headers, "Первая")

    resp = await client.post("/api/v1/teams", json={"name": "Вторая"}, headers=headers)
    assert resp.status_code == 409, resp.text
    assert resp.json()["error"]["code"] == "limit_reached"


@pytest.mark.asyncio
async def test_songs_locked_after_downgrade(client: AsyncClient, db_session: AsyncSession) -> None:
    """Песни сверх лимита (после даунгрейда на Free) помечаются locked и отдают 403."""
    headers = auth_headers(await login(client, "owner_locked_songs"))
    team_id = await create_team(client, headers, "Песни")

    # Пока Pro — наливаем больше песен, чем влезает на Free (лимит 15).
    await _set_plan(db_session, team_id=team_id, plan="pro")
    for i in range(16):
        resp = await client.post(
            f"/api/v1/teams/{team_id}/songs",
            json={"title": f"Песня {i:02d}"},
            headers=headers,
        )
        assert resp.status_code == 201, resp.text

    # Даунгрейд на Free — самые поздние песни блокируются.
    await _set_plan(db_session, team_id=team_id, plan="free")

    list_resp = await client.get(f"/api/v1/teams/{team_id}/songs", headers=headers)
    assert list_resp.status_code == 200, list_resp.text
    songs = list_resp.json()
    assert len(songs) == 16
    locked = [s for s in songs if s["locked"]]
    unlocked = [s for s in songs if not s["locked"]]
    assert len(locked) == 1
    assert len(unlocked) == 15

    detail_locked = await client.get(
        f"/api/v1/teams/{team_id}/songs/{locked[0]['id']}", headers=headers
    )
    assert detail_locked.status_code == 403, detail_locked.text

    detail_ok = await client.get(
        f"/api/v1/teams/{team_id}/songs/{unlocked[0]['id']}", headers=headers
    )
    assert detail_ok.status_code == 200, detail_ok.text


@pytest.mark.asyncio
async def test_member_over_limit_is_locked(client: AsyncClient, db_session: AsyncSession) -> None:
    """Участник сверх лимита (новейший) теряет доступ; владелец — нет."""
    headers = auth_headers(await login(client, "owner_member_lock"))
    team_id = await create_team(client, headers, "Состав")
    team_uuid = uuid.UUID(team_id)

    team = await team_repo.get_by_id(db_session, team_id=team_uuid)
    assert team is not None

    # Добавляем 7 участников после владельца (Free max_members=7 → 8-й вне лимита).
    base = datetime.now(UTC) + timedelta(days=1)
    extras: list[Membership] = []
    for i in range(7):
        user = await user_repo.create_user_with_identity(
            db_session,
            display_name=f"Участник {i}",
            avatar_url=None,
            provider="telegram",
            identifier=f"member-lock-{uuid.uuid4()}",
        )
        membership = Membership(
            user_id=user.id,
            team_id=team_uuid,
            access_level=AccessLevel.MEMBER,
            joined_at=base + timedelta(minutes=i),
        )
        db_session.add(membership)
        extras.append(membership)
    await db_session.commit()

    # Владелец (rank 1) — внутри лимита.
    owner_ms = await _get_membership(db_session, team_id=team_uuid, user_id=team.owner_user_id)
    assert await billing_service.is_membership_within_limit(
        db_session, team_id=team_uuid, membership=owner_ms
    )

    # Самый ранний из добавленных (rank 2) — внутри; самый поздний (rank 8) — заблокирован.
    assert await billing_service.is_membership_within_limit(
        db_session, team_id=team_uuid, membership=extras[0]
    )
    assert not await billing_service.is_membership_within_limit(
        db_session, team_id=team_uuid, membership=extras[-1]
    )


@pytest.mark.asyncio
async def test_leader_over_moderator_limit_demoted(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Лидер сверх лимита модераторов (Free=0) понижается до member по правам."""
    headers = auth_headers(await login(client, "owner_mod_lock"))
    team_id = await create_team(client, headers, "Модераторы")
    team_uuid = uuid.UUID(team_id)

    user = await user_repo.create_user_with_identity(
        db_session,
        display_name="Лидер",
        avatar_url=None,
        provider="telegram",
        identifier=f"mod-lock-{uuid.uuid4()}",
    )
    leader = Membership(
        user_id=user.id,
        team_id=team_uuid,
        access_level=AccessLevel.LEADER,
    )
    db_session.add(leader)
    await db_session.commit()

    effective = await billing_service.effective_access_level(
        db_session, team_id=team_uuid, membership=leader
    )
    assert effective == AccessLevel.MEMBER


@pytest.mark.asyncio
async def test_file_download_blocked_on_free(client: AsyncClient, db_session: AsyncSession) -> None:
    """Скачивание файла недоступно на Free (max_storage_bytes=0)."""
    headers = auth_headers(await login(client, "owner_file_gate"))
    team_id = await create_team(client, headers, "Файлы")
    team_uuid = uuid.UUID(team_id)
    team = await team_repo.get_by_id(db_session, team_id=team_uuid)
    assert team is not None

    file = await file_repo.create_file(
        db_session,
        team_id=team_uuid,
        s3_key=f"teams/{team_id}/note.pdf",
        original_name="note.pdf",
        content_type="application/pdf",
        size_bytes=1024,
        created_by=team.owner_user_id,
    )
    await db_session.commit()

    service = FileService(db_session)
    with pytest.raises(PermissionDeniedError):
        await service.get_download_url(file_id=file.id, user_id=team.owner_user_id)


async def _get_membership(
    db: AsyncSession, *, team_id: uuid.UUID, user_id: uuid.UUID
) -> Membership:
    from app.repositories import membership_repo

    membership = await membership_repo.get_by_user_team(db, user_id=user_id, team_id=team_id)
    assert membership is not None
    return membership
