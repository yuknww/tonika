"""Табличные тесты политики действий над участниками (`member_policy`) — без БД."""

from __future__ import annotations

import uuid

import pytest

from app.core.errors import PermissionDeniedError, ValidationError
from app.models.enums import AccessLevel
from app.models.membership import Membership
from app.services import member_policy


def _member(level: AccessLevel) -> Membership:
    return Membership(id=uuid.uuid4(), user_id=uuid.uuid4(), access_level=level.value)


# --- remove -----------------------------------------------------------------


@pytest.mark.parametrize("level", [AccessLevel.MEMBER, AccessLevel.SONG_EDITOR])
def test_member_and_song_editor_can_leave_themselves(level: AccessLevel) -> None:
    actor = _member(level)
    member_policy.ensure_can_remove_member(actor=actor, target=actor)


@pytest.mark.parametrize("level", [AccessLevel.LEADER, AccessLevel.OWNER])
def test_leader_and_owner_cannot_leave_via_remove(level: AccessLevel) -> None:
    actor = _member(level)
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_remove_member(actor=actor, target=actor)


def test_member_cannot_remove_other_member() -> None:
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_remove_member(
            actor=_member(AccessLevel.MEMBER), target=_member(AccessLevel.MEMBER)
        )


def test_leader_removes_member_but_not_leader() -> None:
    leader = _member(AccessLevel.LEADER)
    member_policy.ensure_can_remove_member(actor=leader, target=_member(AccessLevel.MEMBER))
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_remove_member(actor=leader, target=_member(AccessLevel.LEADER))


def test_owner_removes_leader() -> None:
    member_policy.ensure_can_remove_member(
        actor=_member(AccessLevel.OWNER), target=_member(AccessLevel.LEADER)
    )


# --- edit roles -------------------------------------------------------------


def test_member_edits_own_roles_only() -> None:
    actor = _member(AccessLevel.MEMBER)
    member_policy.ensure_can_edit_member_roles(actor=actor, target=actor)
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_edit_member_roles(actor=actor, target=_member(AccessLevel.MEMBER))


def test_leader_edits_member_roles_but_not_owner_roles() -> None:
    leader = _member(AccessLevel.LEADER)
    member_policy.ensure_can_edit_member_roles(actor=leader, target=_member(AccessLevel.MEMBER))
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_edit_member_roles(actor=leader, target=_member(AccessLevel.OWNER))


def test_owner_edits_leader_roles() -> None:
    member_policy.ensure_can_edit_member_roles(
        actor=_member(AccessLevel.OWNER), target=_member(AccessLevel.LEADER)
    )


# --- change access ----------------------------------------------------------


def test_cannot_change_own_access_level() -> None:
    owner = _member(AccessLevel.OWNER)
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_change_access(
            actor=owner, target=owner, new_level=AccessLevel.LEADER
        )


def test_owner_level_changes_only_via_transfer() -> None:
    with pytest.raises(PermissionDeniedError):
        member_policy.ensure_can_change_access(
            actor=_member(AccessLevel.OWNER),
            target=_member(AccessLevel.OWNER),
            new_level=AccessLevel.MEMBER,
        )


@pytest.mark.parametrize("level", [AccessLevel.OWNER, AccessLevel.GUEST])
def test_non_assignable_levels_are_rejected(level: AccessLevel) -> None:
    with pytest.raises(ValidationError):
        member_policy.ensure_can_change_access(
            actor=_member(AccessLevel.OWNER), target=_member(AccessLevel.MEMBER), new_level=level
        )


@pytest.mark.parametrize("level", sorted(member_policy.ASSIGNABLE_LEVELS))
def test_assignable_levels_are_allowed(level: AccessLevel) -> None:
    member_policy.ensure_can_change_access(
        actor=_member(AccessLevel.OWNER), target=_member(AccessLevel.MEMBER), new_level=level
    )
