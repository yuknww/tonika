"""Юнит-тесты матрицы прав доступа (без БД, без I/O)."""

from __future__ import annotations

import pytest

from app.core.permissions import has_min_access, has_permission
from app.models.enums import AccessLevel

# ---------------------------------------------------------------------------
# Табличные тесты has_min_access
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "level, minimum, expected",
    [
        # Владелец выше лидера
        (AccessLevel.OWNER, AccessLevel.LEADER, True),
        # Участник ниже лидера
        (AccessLevel.MEMBER, AccessLevel.LEADER, False),
        # Владелец равен владельцу
        (AccessLevel.OWNER, AccessLevel.OWNER, True),
        # Гость ниже любого реального уровня
        (AccessLevel.GUEST, AccessLevel.MEMBER, False),
        # Редактор песен выше участника
        (AccessLevel.SONG_EDITOR, AccessLevel.MEMBER, True),
        # Редактор песен ниже лидера
        (AccessLevel.SONG_EDITOR, AccessLevel.LEADER, False),
        # Участник равен участнику
        (AccessLevel.MEMBER, AccessLevel.MEMBER, True),
        # Лидер ниже владельца
        (AccessLevel.LEADER, AccessLevel.OWNER, False),
        # Гость равен гостю
        (AccessLevel.GUEST, AccessLevel.GUEST, True),
    ],
)
def test_has_min_access(level: AccessLevel, minimum: AccessLevel, expected: bool) -> None:
    """has_min_access корректно сравнивает уровни доступа."""
    assert has_min_access(level, minimum) is expected


# ---------------------------------------------------------------------------
# Тесты has_permission (конкретные действия)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "level, permission, expected",
    [
        # Владелец может удалить команду
        (AccessLevel.OWNER, "team.delete", True),
        # Лидер не может удалить команду
        (AccessLevel.LEADER, "team.delete", False),
        # Редактор песен может редактировать песни
        (AccessLevel.SONG_EDITOR, "song.edit", True),
        # Участник не может управлять приглашениями
        (AccessLevel.MEMBER, "member.invite", False),
        # Лидер может управлять приглашениями
        (AccessLevel.LEADER, "member.invite", True),
        # Участник может просматривать сет-лист
        (AccessLevel.MEMBER, "setlist.view", True),
        # Гость не может просматривать сет-лист
        (AccessLevel.GUEST, "setlist.view", False),
        # Владелец может управлять правами участников
        (AccessLevel.OWNER, "member.set_access", True),
        # Лидер не может изменять права участников
        (AccessLevel.LEADER, "member.set_access", False),
        # Несуществующее право всегда False
        (AccessLevel.OWNER, "nonexistent.action", False),
    ],
)
def test_has_permission(level: AccessLevel, permission: str, expected: bool) -> None:
    """has_permission корректно проверяет права по матрице PERMISSIONS."""
    assert has_permission(level, permission) is expected
