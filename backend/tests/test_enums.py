"""Тесты enum-значений и ORM-моделей (без БД)."""

from __future__ import annotations

import pytest

from app.models import (
    AuthIdentity,
    Invite,
    Membership,
    MembershipRole,
    Subscription,
    Team,
    TeamRole,
    TeamUsage,
    User,
)
from app.models.enums import (
    AccessLevel,
    AuthProvider,
    MembershipRoleKind,
    SubscriptionPlan,
    SubscriptionStatus,
)


@pytest.mark.parametrize(
    ("enum_member", "expected_value"),
    [
        (AccessLevel.OWNER, "owner"),
        (AccessLevel.LEADER, "leader"),
        (AccessLevel.SONG_EDITOR, "song_editor"),
        (AccessLevel.MEMBER, "member"),
        (AccessLevel.GUEST, "guest"),
        (MembershipRoleKind.PRIMARY, "primary"),
        (MembershipRoleKind.SECONDARY, "secondary"),
        (AuthProvider.TELEGRAM, "telegram"),
        (AuthProvider.EMAIL, "email"),
        (SubscriptionPlan.FREE, "free"),
        (SubscriptionPlan.TEAM, "team"),
        (SubscriptionPlan.PRO, "pro"),
        (SubscriptionStatus.ACTIVE, "active"),
        (SubscriptionStatus.PAST_DUE, "past_due"),
        (SubscriptionStatus.CANCELED, "canceled"),
    ],
)
def test_str_enum_values_match_expected_strings(
    enum_member: str, expected_value: str
) -> None:
    """Значения StrEnum совпадают со строками в CHECK-ограничениях."""
    assert enum_member == expected_value
    assert str(enum_member) == expected_value


@pytest.mark.parametrize(
    ("model", "expected_tablename"),
    [
        (User, "users"),
        (AuthIdentity, "auth_identities"),
        (Subscription, "subscriptions"),
        (Team, "teams"),
        (TeamRole, "team_roles"),
        (TeamUsage, "team_usage"),
        (Membership, "memberships"),
        (MembershipRole, "membership_roles"),
        (Invite, "invites"),
    ],
)
def test_models_have_expected_tablenames(model: type, expected_tablename: str) -> None:
    """Ключевые ORM-модели объявляют корректные имена таблиц."""
    assert model.__tablename__ == expected_tablename
