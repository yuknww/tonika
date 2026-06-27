"""Матрица прав доступа и вспомогательные функции проверки.

Права привязаны к уровню доступа (access_level) участника команды.
Подробнее — см. docs/architecture/permissions.md.
"""

from app.models.enums import AccessLevel

# Упорядочение уровней для сравнения «минимального» доступа
_ORDER: dict[AccessLevel, int] = {
    AccessLevel.OWNER: 4,
    AccessLevel.LEADER: 3,
    AccessLevel.SONG_EDITOR: 2,
    AccessLevel.MEMBER: 1,
    AccessLevel.GUEST: 0,
}

# Матрица разрешений: ключ — действие, значение — множество допустимых уровней
PERMISSIONS: dict[str, set[AccessLevel]] = {
    "team.update": {AccessLevel.OWNER},
    "team.delete": {AccessLevel.OWNER},
    "member.invite": {AccessLevel.OWNER, AccessLevel.LEADER},
    "member.remove": {AccessLevel.OWNER, AccessLevel.LEADER},
    "member.set_access": {AccessLevel.OWNER},
    "event.manage": {AccessLevel.OWNER, AccessLevel.LEADER},
    "assignment.manage": {AccessLevel.OWNER, AccessLevel.LEADER},
    "song.edit": {AccessLevel.OWNER, AccessLevel.LEADER, AccessLevel.SONG_EDITOR},
    "setlist.manage": {AccessLevel.OWNER, AccessLevel.LEADER},
    "setlist.view": {
        AccessLevel.OWNER,
        AccessLevel.LEADER,
        AccessLevel.SONG_EDITOR,
        AccessLevel.MEMBER,
    },
}


def has_min_access(level: AccessLevel, minimum: AccessLevel) -> bool:
    """Возвращает True, если level >= minimum по иерархии доступа."""
    return _ORDER[level] >= _ORDER[minimum]


def has_permission(level: AccessLevel, permission: str) -> bool:
    """Возвращает True, если данный уровень входит в матрицу разрешений для действия."""
    return level in PERMISSIONS.get(permission, set())
