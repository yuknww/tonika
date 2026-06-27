"""Проверки тарифов и лимитов (billing-ready, см. docs/product/monetization.md)."""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import PLAN_FEATURES, PLAN_LIMITS
from app.core.errors import LimitReachedError, PermissionDeniedError
from app.repositories import team_repo, user_repo

logger = logging.getLogger(__name__)

_USAGE_KEYS = {
    "max_members": "member_count",
    "max_songs": "song_count",
    "max_storage_bytes": "storage_bytes",
}


async def get_team_plan(db: AsyncSession, *, team_id: uuid.UUID) -> str:
    """Возвращает тариф команды (наследуется от подписки владельца)."""
    team = await team_repo.get_by_id(db, team_id=team_id)
    if team is None:
        return "free"
    subscription = await user_repo.get_subscription_by_owner(
        db,
        owner_user_id=team.owner_user_id,
    )
    if subscription is None:
        return "free"
    return str(subscription.plan)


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
    """Проверяет тарифный лимит с учётом приращения.

    При выключенном enforcement только логирует превышение.
    """
    plan = await get_team_plan(db, team_id=team_id)
    limits = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"])
    limit = limits.get(resource)
    if limit is None:
        return

    usage = await team_repo.get_usage(db, team_id=team_id)
    if usage is None:
        return

    usage_attr = _USAGE_KEYS.get(resource)
    if usage_attr is None:
        return

    used = getattr(usage, usage_attr) + increment
    if used <= limit:
        return

    message = f"Лимит тарифа ({resource}): {used} / {limit}"
    details = {"resource": resource, "limit": limit, "used": used}

    if get_settings().billing_enforced:
        raise LimitReachedError(message, details=details)

    logger.warning("billing: превышен лимит (enforcement выключен): %s", message)


async def check_moderator_limit(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
    increment: int = 0,
) -> None:
    """Проверяет лимит модераторов (access_level=leader, без владельца).

    При выключенном enforcement только логирует превышение.
    """
    from app.models.enums import AccessLevel
    from app.repositories import membership_repo

    plan = await get_team_plan(db, team_id=team_id)
    limits = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"])
    limit = limits.get("max_moderators")
    if limit is None:
        return

    used = await membership_repo.count_by_access_level(
        db,
        team_id=team_id,
        access_level=AccessLevel.LEADER,
    )
    used += increment
    if used <= limit:
        return

    message = f"Лимит тарифа (max_moderators): {used} / {limit}"
    details = {"resource": "max_moderators", "limit": limit, "used": used}

    if get_settings().billing_enforced:
        raise LimitReachedError(message, details=details)

    logger.warning("billing: превышен лимит (enforcement выключен): %s", message)
