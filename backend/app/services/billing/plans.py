"""Тариф команды и владельца: чтение подписки, срок действия, ручная выдача, даунгрейд истёкших.

Тариф привязан к владельцу аккаунта (`Subscription.owner_user_id`), команда наследует его.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import SubscriptionPlan, SubscriptionStatus
from app.repositories import team_repo, user_repo

logger = logging.getLogger(__name__)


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
