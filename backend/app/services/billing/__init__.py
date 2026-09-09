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

from app.services.billing.enforcement import (
    effective_access_level,
    is_membership_within_limit,
    is_song_locked,
    locked_song_ids,
    require_song_unlocked,
    resolve_membership_access,
)
from app.services.billing.limits import (
    check_limit,
    check_moderator_limit,
    check_team_limit,
    feature_enabled,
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
