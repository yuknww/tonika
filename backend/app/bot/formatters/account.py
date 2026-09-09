"""Сообщения об аккаунте и команде: смена доступа, передача владения, приветствие /start."""

from __future__ import annotations

from app.bot.formatters.text import esc

_ACCESS_LEVEL_LABELS = {
    "owner": "владелец",
    "leader": "модератор",
    "song_editor": "редактор песен",
    "member": "участник",
    "guest": "гость",
}


def _access_label(level: str) -> str:
    return _ACCESS_LEVEL_LABELS.get(level, level)


def access_level_changed_message(
    *,
    team_name: str,
    old_level: str,
    new_level: str,
) -> str:
    """Уведомление участнику о смене access_level."""
    return "\n".join(
        [
            f"🔑 Обновлён уровень доступа в команде «{esc(team_name)}»",
            f"Было: {_access_label(old_level)} → стало: {_access_label(new_level)}",
        ]
    )


def ownership_transferred_new_owner_message(*, team_name: str) -> str:
    """Уведомление новому владельцу команды."""
    return f"👑 Вы стали владельцем команды «{esc(team_name)}»"


def ownership_transferred_former_owner_message(*, team_name: str) -> str:
    """Уведомление бывшему владельцу команды."""
    return (
        f"👑 Владение командой «{esc(team_name)}» передано другому участнику. "
        "Ваш уровень доступа — участник."
    )


def start_message_registered() -> str:
    """Текст /start для пользователя, уже вошедшего в приложение."""
    return "\n".join(
        [
            "✅ Готово! Я буду присылать:",
            "• уведомления о назначениях и напоминания о репетициях/служениях",
            "• запрос подтвердить участие — прямо здесь, одной кнопкой",
            "",
            "Открой приложение, если нужно посмотреть расписание или сет-лист.",
        ]
    )


def start_message_unregistered() -> str:
    """Текст /start для пользователя без входа в приложение."""
    return "\n".join(
        [
            "👋 Привет! Я бот Tonika — помогаю команде служения не забывать "
            "о репетициях, служениях и материалах.",
            "",
            "Чтобы бот заработал, войди в приложение через Telegram — тогда сюда будут "
            "приходить напоминания и можно будет подтверждать участие одной кнопкой.",
        ]
    )
