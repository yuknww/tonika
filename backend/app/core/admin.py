"""Платформенный админ — межкомандный доступ к admin-панели (не путать с access_level).

`access_level`/`team_role`/`event_role` — права **внутри команды** (см. glossary.md).
Платформенный админ — совсем другое измерение: список Telegram ID, которым доступен
инструмент управления аккаунтами/тарифами поверх всех команд (см. `docs/architecture/admin.md`).
В MVP это один человек (владелец продукта), список задаётся переменной окружения.
"""

from __future__ import annotations

from app.core.config import get_settings


def _admin_telegram_ids() -> set[str]:
    raw = get_settings().platform_admin_telegram_ids
    return {item.strip() for item in raw.split(",") if item.strip()}


def is_platform_admin_identifier(telegram_id: str | None) -> bool:
    """Входит ли Telegram ID в список платформенных админов."""
    if not telegram_id:
        return False
    return telegram_id in _admin_telegram_ids()
