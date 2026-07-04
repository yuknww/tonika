"""Проверки тарифов и лимитов (billing-ready, см. docs/product/monetization.md).

Помимо проверок «можно ли добавить» (`check_limit`), здесь живёт логика
анти-абуза при даунгрейде: если команда оказалась над лимитом тарифа, доступны
только N самых ранних сущностей (по дате создания), остальное блокируется.
Ничего не удаляется — при возврате на старший тариф всё снова доступно.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import PLAN_FEATURES, PLAN_LIMITS
from app.core.errors import LimitReachedError, PermissionDeniedError
from app.models.enums import AccessLevel, SubscriptionPlan, SubscriptionStatus
from app.models.membership import Membership
from app.repositories import membership_repo, song_repo, team_repo, user_repo

logger = logging.getLogger(__name__)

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


@dataclass(frozen=True)
class OwnerSubscriptionInfo:
    """Снимок подписки владельца аккаунта для UI и проверок лимитов."""

    plan: str
    status: str
    valid_until: datetime | None


async def get_team_plan(db: AsyncSession, *, team_id: uuid.UUID) -> str:
    """Возвращает тариф команды (наследуется от подписки владельца)."""
    subscription = await get_team_subscription(db, team_id=team_id)
    return subscription.plan


async def get_team_subscription(
    db: AsyncSession,
    *,
    team_id: uuid.UUID,
) -> OwnerSubscriptionInfo:
    """Возвращает подписку владельца команды (план, статус, срок действия)."""
    team = await team_repo.get_by_id(db, team_id=team_id)
    if team is None:
        return OwnerSubscriptionInfo(plan="free", status="active", valid_until=None)
    return await get_owner_subscription(db, owner_user_id=team.owner_user_id)


async def get_owner_plan(db: AsyncSession, *, owner_user_id: uuid.UUID) -> str:
    """Возвращает тариф владельца аккаунта (по умолчанию free)."""
    subscription = await get_owner_subscription(db, owner_user_id=owner_user_id)
    return subscription.plan


async def get_owner_subscription(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
) -> OwnerSubscriptionInfo:
    """Возвращает подписку владельца аккаунта (по умолчанию free/active).

    Защитная проверка срока: если `valid_until` уже в прошлом, план считается
    истёкшим и отдаётся как `free`, даже если фоновая задача-даунгрейд ещё не
    прошла (см. `downgrade_expired_subscriptions`). Так корректность не зависит
    от того, успел ли отработать планировщик.
    """
    subscription = await user_repo.get_subscription_by_owner(db, owner_user_id=owner_user_id)
    if subscription is None:
        return OwnerSubscriptionInfo(plan="free", status="active", valid_until=None)
    return effective_subscription_info(
        plan=subscription.plan,
        status=subscription.status,
        valid_until=subscription.valid_until,
    )


def is_plan_expired(plan: str, valid_until: datetime | None) -> bool:
    """Истёк ли срок платного плана. У `free` срока действия нет."""
    if plan == SubscriptionPlan.FREE or valid_until is None:
        return False
    return valid_until < datetime.now(UTC)


def effective_subscription_info(
    *,
    plan: str,
    status: str,
    valid_until: datetime | None,
) -> OwnerSubscriptionInfo:
    """Строит снимок подписки с учётом истечения срока (план → `free`, если истёк).

    Общая точка для `get_owner_subscription` и admin-панели (список аккаунтов),
    чтобы отображение везде совпадало с фактическим поведением проверок доступа.
    """
    if is_plan_expired(plan, valid_until):
        return OwnerSubscriptionInfo(
            plan=SubscriptionPlan.FREE, status=status, valid_until=valid_until
        )
    return OwnerSubscriptionInfo(plan=str(plan), status=str(status), valid_until=valid_until)


async def grant_plan(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
    plan: str,
    valid_until: datetime | None,
    granted_by: uuid.UUID | None = None,
) -> OwnerSubscriptionInfo:
    """Ручная выдача тарифа владельцу аккаунта на срок (см. docs/architecture/admin.md).

    `valid_until = None` — план без ограничения по сроку. Коммитит изменение сразу.
    `granted_by` — id платформенного админа, выполнившего выдачу (только для лога;
    отдельного аудит-лога в MVP нет).
    """
    subscription = await user_repo.upsert_subscription(
        db,
        owner_user_id=owner_user_id,
        plan=plan,
        status=SubscriptionStatus.ACTIVE,
        valid_until=valid_until,
    )
    await db.commit()
    logger.info(
        "billing: выдан тариф вручную",
        extra={
            "owner_user_id": str(owner_user_id),
            "plan": plan,
            "valid_until": valid_until.isoformat() if valid_until else None,
            "granted_by": str(granted_by) if granted_by else None,
        },
    )
    return OwnerSubscriptionInfo(
        plan=str(subscription.plan),
        status=str(subscription.status),
        valid_until=subscription.valid_until,
    )


async def downgrade_expired_subscriptions(db: AsyncSession) -> int:
    """Переводит платные подписки с истёкшим сроком на `free`. Возвращает число.

    Вызывается периодически планировщиком воркера (`app.worker`). Отдельно от
    защитной проверки в `get_owner_subscription` — та лишь скрывает истёкший план
    на чтении, а эта функция фиксирует даунгрейд в БД (важно для отчётов/usage,
    чтобы не проверять срок на каждый запрос вручную). Атомарная `UPDATE` в
    репозитории исключает затирание параллельной ручной выдачи тарифа (admin-панель).
    """
    now = datetime.now(UTC)
    downgraded = await user_repo.downgrade_expired_subscriptions(db, now=now)
    if downgraded:
        logger.info(
            "billing: истёкшие подписки откачены на free",
            extra={"owner_user_ids": [str(owner_id) for owner_id in downgraded]},
        )
        await db.commit()
    return len(downgraded)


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

    message = _limit_message(resource, limit=limit, used=used)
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

    message = _limit_message("max_moderators", limit=limit, used=used)
    details = {"resource": "max_moderators", "limit": limit, "used": used}

    if get_settings().billing_enforced:
        raise LimitReachedError(message, details=details)

    logger.warning("billing: превышен лимит (enforcement выключен): %s", message)


async def check_team_limit(
    db: AsyncSession,
    *,
    owner_user_id: uuid.UUID,
    increment: int = 1,
) -> None:
    """Проверяет лимит числа команд на владельца аккаунта (max_teams).

    При выключенном enforcement только логирует превышение.
    """
    plan = await get_owner_plan(db, owner_user_id=owner_user_id)
    limit = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"]).get("max_teams")
    if limit is None:
        return

    used = await team_repo.count_teams_by_owner(db, owner_user_id=owner_user_id) + increment
    if used <= limit:
        return

    message = _limit_message("max_teams", limit=limit, used=used)
    details = {"resource": "max_teams", "limit": limit, "used": used}

    if get_settings().billing_enforced:
        raise LimitReachedError(message, details=details)

    logger.warning("billing: превышен лимит (enforcement выключен): %s", message)


# ---------------------------------------------------------------------------
# Анти-абуз при даунгрейде: блокировка «лишних» сущностей сверх лимита.
# Доступны самые ранние N (по дате создания), остальное read-only / без доступа.
# Всё ниже — no-op при выключенном enforcement и при безлимитном (None) тарифе.
# ---------------------------------------------------------------------------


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

    Возвращает `(within_member_limit, effective_access_level)`. Используется на горячем
    auth-пути (`require_access`/`require_permission`), чтобы не дублировать запросы.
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
