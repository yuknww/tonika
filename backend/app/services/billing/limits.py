"""Платные фичи и лимиты тарифа: «можно ли добавить ещё» и «доступна ли функция».

Лимиты — данные плана (`PLAN_LIMITS`, `PLAN_FEATURES` в `core.constants`). При выключенном
`billing_enforced` превышение только логируется — так MVP живёт без оплаты.
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import PLAN_FEATURES, PLAN_LIMITS
from app.core.errors import LimitReachedError, PermissionDeniedError
from app.models.enums import AccessLevel
from app.repositories import membership_repo, team_repo
from app.services.billing.plans import get_owner_plan, get_team_plan

logger = logging.getLogger(__name__)

# Лимит тарифа → поле счётчика `TeamUsage`, по которому он проверяется.
_USAGE_KEYS = {
    "max_members": "member_count",
    "max_songs": "song_count",
    "max_storage_bytes": "storage_bytes",
}


def _limit_message(resource: str, *, limit: int, used: int) -> str:
    """Человекочитаемое сообщение о достигнутом лимите (user-facing)."""
    if resource == "max_songs":
        return (
            f"Достигнут лимит песен на текущем тарифе ({limit}). "
            "Перейдите на Team, чтобы добавлять без ограничений."
        )
    if resource == "max_members":
        return f"Достигнут лимит участников на текущем тарифе ({limit})."
    if resource == "max_teams":
        return f"Достигнут лимит команд на текущем тарифе ({limit})."
    if resource == "max_moderators":
        return f"Достигнут лимит модераторов на текущем тарифе ({limit})."
    if resource == "max_storage_bytes":
        return "Достигнут лимит хранилища тарифа."
    return f"Достигнут лимит тарифа ({limit})."


def _enforce_or_log(resource: str, *, limit: int, used: int) -> None:
    """Превышение: исключение при включённом enforcement, иначе предупреждение в лог."""
    message = _limit_message(resource, limit=limit, used=used)
    if get_settings().billing_enforced:
        raise LimitReachedError(
            message, details={"resource": resource, "limit": limit, "used": used}
        )
    logger.warning("billing: превышен лимит (enforcement выключен): %s", message)


async def feature_enabled(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    feature: str,
) -> bool:
    """Проверяет доступность платной фичи для команды.

    При выключенном `billing_enforced` всегда разрешает (MVP).
    """
    if not get_settings().billing_enforced:
        return True

    plan = await get_team_plan(db, team_id=team_id)
    flags = PLAN_FEATURES.get(plan, PLAN_FEATURES["free"])
    return bool(flags.get(feature, False))


async def require_feature(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    feature: str,
) -> None:
    """Требует включённую фичу; иначе — 403."""
    if await feature_enabled(db, team_id=team_id, feature=feature):
        return
    raise PermissionDeniedError("Функция недоступна на вашем тарифе")


async def check_limit(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    resource: str,
    increment: int = 0,
) -> None:
    """Проверяет тарифный лимит по счётчику команды с учётом приращения."""
    plan = await get_team_plan(db, team_id=team_id)
    limit = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"]).get(resource)
    usage_attr = _USAGE_KEYS.get(resource)
    if limit is None or usage_attr is None:
        return

    usage = await team_repo.get_usage(db, team_id=team_id)
    if usage is None:
        return

    used = getattr(usage, usage_attr) + increment
    if used > limit:
        _enforce_or_log(resource, limit=limit, used=used)


async def check_moderator_limit(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    increment: int = 0,
) -> None:
    """Проверяет лимит модераторов (access_level=leader, без владельца)."""
    plan = await get_team_plan(db, team_id=team_id)
    limit = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"]).get("max_moderators")
    if limit is None:
        return

    used = await membership_repo.count_by_access_level(
        db,
        team_id=team_id,
        access_level=AccessLevel.LEADER,
    )
    used += increment
    if used > limit:
        _enforce_or_log("max_moderators", limit=limit, used=used)


async def check_team_limit(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
    increment: int = 1,
) -> None:
    """Проверяет лимит числа команд на владельца аккаунта (max_teams)."""
    plan = await get_owner_plan(db, owner_user_id=owner_user_id)
    limit = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"]).get("max_teams")
    if limit is None:
        return

    used = await team_repo.count_teams_by_owner(db, owner_user_id=owner_user_id) + increment
    if used > limit:
        _enforce_or_log("max_teams", limit=limit, used=used)
