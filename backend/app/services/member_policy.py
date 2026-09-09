"""Политика действий над участниками команды: кто кому что может сделать.

Чистые функции без БД — только `Membership` актора и цели и матрица прав
(`app.core.permissions`, docs/architecture/permissions.md). Все правила «self-service»,
«владельца трогает только владелец» и т. п. собраны здесь, чтобы сервисы участников
и доступа не расходились в трактовке. Нарушение — исключение, успех — тишина.
"""

from __future__ import annotations

from app.core.errors import PermissionDeniedError, ValidationError
from app.core.permissions import has_min_access, has_permission
from app.models.enums import AccessLevel
from app.models.membership import Membership

# Уровни, которые владелец может выставить участнику напрямую (owner — только передачей владения).
ASSIGNABLE_LEVELS = frozenset({AccessLevel.MEMBER, AccessLevel.SONG_EDITOR, AccessLevel.LEADER})

_PROTECTED_LEVELS = frozenset({AccessLevel.OWNER, AccessLevel.LEADER})


def ensure_can_remove_member(*, actor: Membership, target: Membership) -> None:
    """Право удалить участника из команды.

    Self-leave доступен только member/song_editor; владелец и модератор так уйти не могут.
    Чужих удаляют по праву `member.remove`, но владельца/модератора — только владелец.

    Raises:
        PermissionDeniedError: действие запрещено матрицей прав.
    """
    actor_level = AccessLevel(actor.access_level)
    target_level = AccessLevel(target.access_level)

    if actor.id == target.id:
        if target_level in _PROTECTED_LEVELS:
            raise PermissionDeniedError(
                "Владелец и модератор не могут покинуть команду через этот способ"
            )
        if actor_level in {AccessLevel.MEMBER, AccessLevel.SONG_EDITOR}:
            return
        raise PermissionDeniedError("Недостаточно прав для выполнения действия")

    if not has_permission(actor_level, "member.remove"):
        raise PermissionDeniedError("Недостаточно прав для выполнения действия")

    if target_level in _PROTECTED_LEVELS and actor_level != AccessLevel.OWNER:
        raise PermissionDeniedError("Нельзя удалить владельца или модератора")


def ensure_can_edit_member_roles(*, actor: Membership, target: Membership) -> None:
    """Право менять функции (`team_role`) участника.

    Свои функции меняет любой участник (member+); чужие — leader+, а функции
    владельца/модератора — только владелец.

    Raises:
        PermissionDeniedError: действие запрещено матрицей прав.
    """
    actor_level = AccessLevel(actor.access_level)

    if actor.id == target.id:
        if not has_min_access(actor_level, AccessLevel.MEMBER):
            raise PermissionDeniedError("Недостаточно прав для выполнения действия")
        return

    if not has_min_access(actor_level, AccessLevel.LEADER):
        raise PermissionDeniedError("Недостаточно прав для выполнения действия")

    if AccessLevel(target.access_level) in _PROTECTED_LEVELS and actor_level != AccessLevel.OWNER:
        raise PermissionDeniedError("Нельзя редактировать функции владельца или модератора")


def ensure_can_change_access(
    *, actor: Membership, target: Membership, new_level: AccessLevel
) -> None:
    """Право сменить `access_level` участника (право `member.set_access` проверено раньше).

    Свой уровень не меняют; уровень владельца меняется только передачей владения;
    выставить можно лишь уровни из `ASSIGNABLE_LEVELS`.

    Raises:
        PermissionDeniedError: цель — сам актор или владелец.
        ValidationError: недопустимый целевой уровень.
    """
    if actor.id == target.id:
        raise PermissionDeniedError("Нельзя менять свой уровень доступа")

    if AccessLevel(target.access_level) == AccessLevel.OWNER:
        raise PermissionDeniedError(
            "Нельзя менять уровень владельца — используйте передачу владения"
        )

    if new_level not in ASSIGNABLE_LEVELS:
        raise ValidationError("Недопустимый уровень доступа")
