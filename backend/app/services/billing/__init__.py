"""Тарифы и лимиты (billing-ready, см. docs/product/monetization.md).

Кросс-доменная политика без состояния: её вызывают десять сервисов и `deps.py`, поэтому это
пакет модуль-функций `(db, *, ...)`, а не класс. `__init__` — фасад: снаружи пишут
`billing.check_limit(...)`, содержимое разложено по модулям:
- `plans` — чей тариф у команды, срок действия, ручная выдача и даунгрейд истёкших;
- `limits` — платные фичи и лимиты «можно ли добавить ещё»;
- `enforcement` — что происходит сверх лимита после даунгрейда: заблокированные песни
  и участники, фактический уровень доступа.
При `BILLING_ENFORCED = false` (MVP) проверки только логируют превышения.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.services.billing import enforcement, limits
from app.services.billing.enforcement import (
    effective_access_level,
    is_membership_within_limit,
    require_song_unlocked,
    resolve_membership_access,
)
from app.services.billing.limits import (
    check_limit,
    check_moderator_limit,
    check_team_limit,
    require_feature,
)
from app.services.billing.plans import (
    OwnerSubscriptionInfo,
    downgrade_expired_subscriptions,
    effective_subscription_info,
    get_owner_plan,
    get_owner_subscription,
    get_team_plan,
    get_team_subscription,
    grant_plan,
    is_plan_expired,
)

# Три функции фасад не реэкспортирует, а делегирует в момент вызова: их зовут и снаружи,
# и соседние модули пакета. Реэкспорт создал бы второе имя, и подмена в тестах покрывала бы
# только часть вызовов; при делегировании единственный шов — функция в модуле-владельце
# (`limits.feature_enabled`, `enforcement.locked_song_ids`, `enforcement.is_song_locked`),
# и её подмена действует на оба пути. Импортировать фасад из подмодулей нельзя — цикл (C10).


async def feature_enabled(db: AsyncSession, *, team_id: uuid.UUID, feature: str) -> bool:
    """Делегирует `limits.feature_enabled` (см. комментарий выше о шве подмены)."""
    return await limits.feature_enabled(db, team_id=team_id, feature=feature)


async def locked_song_ids(db: AsyncSession, *, team_id: uuid.UUID) -> set[uuid.UUID]:
    """Делегирует `enforcement.locked_song_ids` (см. комментарий выше о шве подмены)."""
    return await enforcement.locked_song_ids(db, team_id=team_id)


async def is_song_locked(db: AsyncSession, *, team_id: uuid.UUID, song_id: uuid.UUID) -> bool:
    """Делегирует `enforcement.is_song_locked` (см. комментарий выше о шве подмены)."""
    return await enforcement.is_song_locked(db, team_id=team_id, song_id=song_id)


__all__ = [
    "OwnerSubscriptionInfo",
    "check_limit",
    "check_moderator_limit",
    "check_team_limit",
    "downgrade_expired_subscriptions",
    "effective_access_level",
    "effective_subscription_info",
    "feature_enabled",
    "get_owner_plan",
    "get_owner_subscription",
    "get_team_plan",
    "get_team_subscription",
    "grant_plan",
    "is_membership_within_limit",
    "is_plan_expired",
    "is_song_locked",
    "locked_song_ids",
    "require_feature",
    "require_song_unlocked",
    "resolve_membership_access",
]
