"""Общий состав демо-команды: функции команды и функции участников.

Используется и seed-скриптом (dev), и рантайм-построителем демо (`environment.py`),
чтобы не дублировать список ролей.
"""

from __future__ import annotations

from app.models.enums import MembershipRoleKind

# Стандартные функции демо-команды (team_role).
TEAM_ROLES: list[str] = ["Барабаны", "Вокал", "Клавиши", "Гитара", "Бас", "Звук"]

# Функции участников: канонич. имя -> [(role_name, kind, can_substitute, is_available)].
# Канонические имена ("Тимофей"/"Анна"/"Сергей") — ключи, которые ожидает построитель
# событий (`app.demo.events.seed_events`); отображаемое имя пользователя может отличаться.
MEMBER_ROLES: dict[str, list[tuple[str, str, bool, bool]]] = {
    "Тимофей": [
        ("Барабаны", MembershipRoleKind.PRIMARY, False, True),
        ("Вокал", MembershipRoleKind.SECONDARY, True, True),
    ],
    "Анна": [
        ("Вокал", MembershipRoleKind.PRIMARY, False, True),
        ("Клавиши", MembershipRoleKind.SECONDARY, True, True),
    ],
    "Сергей": [
        ("Гитара", MembershipRoleKind.PRIMARY, False, True),
        ("Бас", MembershipRoleKind.SECONDARY, True, False),
    ],
}
