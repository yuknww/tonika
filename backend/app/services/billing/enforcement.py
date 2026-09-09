"""Что происходит сверх лимита после даунгрейда: заблокированные песни и участники.

Ничего не удаляется — доступны самые ранние N сущностей (по дате создания/вступления),
остальное блокируется до возврата на старший тариф. Всё здесь — no-op при выключенном
enforcement и при безлимитном (`None`) тарифе. `resolve_membership_access` стоит на горячем
auth-пути (`require_access`/`require_permission`), поэтому считает всё за один проход.
"""

from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import PLAN_LIMITS
from app.core.errors import PermissionDeniedError
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.repositories import membership_repo, song_repo
from app.services.billing.plans import get_team_plan


async def locked_song_ids(db: AsyncSession, *, team_id: uuid.UUID) -> set[uuid.UUID]:
    """Возвращает id песен сверх лимита тарифа (заблокированы к открытию).

    Оставляем самые ранние `max_songs` песен; всё, что создано позже, — locked.
    """
    if not get_settings().billing_enforced:
        return set()

    plan = await get_team_plan(db, team_id=team_id)
    limit = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"]).get("max_songs")
    if limit is None:
        return set()

    ordered = await song_repo.list_ids_by_created(db, team_id=team_id)
    return set(ordered[limit:])


async def is_song_locked(db: AsyncSession, *, team_id: uuid.UUID, song_id: uuid.UUID) -> bool:
    """Проверяет, заблокирована ли конкретная песня лимитом тарифа."""
    locked = await locked_song_ids(db, team_id=team_id)
    return song_id in locked


async def require_song_unlocked(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    song_id: uuid.UUID,
) -> None:
    """Требует, чтобы песня была доступна на тарифе; иначе — 403."""
    if await is_song_locked(db, team_id=team_id, song_id=song_id):
        raise PermissionDeniedError(
            "Песня заблокирована лимитом тарифа. Доступны самые ранние песни "
            "в пределах лимита — вернитесь на старший тариф, чтобы открыть все.",
            details={"reason": "song_locked"},
        )


async def is_membership_within_limit(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    membership: Membership,
) -> bool:
    """Проверяет, входит ли участник в лимит тарифа по числу участников.

    Владелец всегда внутри лимита. Оставляем самых ранних по дате вступления;
    участники сверх лимита (новейшие) считаются заблокированными.
    """
    within, _effective = await resolve_membership_access(db, team_id=team_id, membership=membership)
    return within


async def effective_access_level(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    membership: Membership,
) -> AccessLevel:
    """Возвращает фактический уровень доступа с учётом лимита модераторов.

    Лидеры сверх лимита `max_moderators` (новейшие по дате вступления) временно
    понижаются до `member` для проверок прав. Владелец не затрагивается.
    """
    _within, effective = await resolve_membership_access(db, team_id=team_id, membership=membership)
    return effective


async def resolve_membership_access(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    membership: Membership,
) -> tuple[bool, AccessLevel]:
    """Считает за один проход: внутри ли участник лимита и его фактический уровень.

    Возвращает `(within_member_limit, effective_access_level)`.
    """
    raw = AccessLevel(membership.access_level)
    if not get_settings().billing_enforced or raw == AccessLevel.OWNER:
        return True, raw

    plan = await get_team_plan(db, team_id=team_id)
    limits = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"])
    member_limit = limits.get("max_members")
    moderator_limit = limits.get("max_moderators")
    if member_limit is None and (raw != AccessLevel.LEADER or moderator_limit is None):
        return True, raw

    ordered = await membership_repo.list_active_ordered(db, team_id=team_id)

    within = True
    if member_limit is not None:
        within = _rank_within_limit(ordered, membership.id, member_limit)

    effective = raw
    if raw == AccessLevel.LEADER and moderator_limit is not None:
        leaders = [(mid, level) for mid, level in ordered if level == AccessLevel.LEADER]
        if not _rank_within_limit(leaders, membership.id, moderator_limit):
            effective = AccessLevel.MEMBER

    return within, effective


def _rank_within_limit(
    ordered: list[tuple[uuid.UUID, str]],
    target_id: uuid.UUID,
    limit: int,
) -> bool:
    """True, если `target_id` входит в первые `limit` элементов упорядоченного списка.

    Если элемент не найден (например, неактивен) — не блокируем (True).
    """
    for rank, (membership_id, _level) in enumerate(ordered, start=1):
        if membership_id == target_id:
            return rank <= limit
    return True
