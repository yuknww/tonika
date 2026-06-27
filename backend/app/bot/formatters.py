"""Чистые функции форматирования сообщений и клавиатур бота.

Без сетевых вызовов и БД — только сборка текста/кнопок. Это упрощает тесты
(снапшоты текста) и держит UX-логику в одном месте.
"""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup

from app.models.enums import EventAssignmentStatus

# Часовой пояс отображения дат в боте (как на фронте — dates.ts).
_DISPLAY_TZ = ZoneInfo("Europe/Moscow")

# Короткие месяцы для человекочитаемых дат.
_MONTHS_RU = [
    "янв",
    "фев",
    "мар",
    "апр",
    "май",
    "июн",
    "июл",
    "авг",
    "сен",
    "окт",
    "ноя",
    "дек",
]

# Подписи статусов для кнопок и квитанций.
_STATUS_BUTTON = {
    EventAssignmentStatus.CONFIRMED: "Буду ✅",
    EventAssignmentStatus.DECLINED: "Не могу ❌",
    EventAssignmentStatus.MAYBE: "Под вопросом 🤔",
}
_STATUS_RECEIPT = {
    EventAssignmentStatus.CONFIRMED: "✅ Ты подтвердил участие",
    EventAssignmentStatus.DECLINED: "❌ Ты отметил «не могу»",
    EventAssignmentStatus.MAYBE: "🤔 Ты ответил «под вопросом»",
}
_STATUS_SHORT = {
    EventAssignmentStatus.CONFIRMED: "✅ Буду",
    EventAssignmentStatus.DECLINED: "❌ Не могу",
    EventAssignmentStatus.MAYBE: "🤔 Под вопросом",
}


def _to_display_tz(dt: datetime) -> datetime:
    """Переводит aware/naive datetime в Europe/Moscow для UI."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=ZoneInfo("UTC")).astimezone(_DISPLAY_TZ)
    return dt.astimezone(_DISPLAY_TZ)


def fmt_datetime(dt: datetime) -> str:
    """Человекочитаемая дата-время: «18 янв, 11:00» (Europe/Moscow)."""
    local = _to_display_tz(dt)
    return f"{local.day} {_MONTHS_RU[local.month - 1]}, {local.hour:02d}:{local.minute:02d}"


def fmt_time(dt: datetime) -> str:
    """Только время: «9:40» (Europe/Moscow)."""
    local = _to_display_tz(dt)
    return f"{local.hour}:{local.minute:02d}"


def _roles_line(role_names: list[str]) -> str:
    return ", ".join(role_names) if role_names else "—"


def confirm_keyboard(assignment_id: str) -> InlineKeyboardMarkup:
    """Ряд inline-кнопок подтверждения участия."""
    buttons = [
        InlineKeyboardButton(
            text=_STATUS_BUTTON[status],
            callback_data=f"a:{assignment_id}:{status.value}",
        )
        for status in (
            EventAssignmentStatus.CONFIRMED,
            EventAssignmentStatus.DECLINED,
            EventAssignmentStatus.MAYBE,
        )
    ]
    return InlineKeyboardMarkup(inline_keyboard=[buttons])


def assignment_message(
    *,
    event_title: str,
    service_datetime: datetime,
    soundcheck_datetime: datetime | None,
    rehearsal_datetime: datetime | None,
    role_names: list[str],
) -> str:
    """Лаконичное сообщение о назначении (с шапкой и деталями)."""
    head = f"🗓 {fmt_datetime(service_datetime)}"
    if soundcheck_datetime is not None:
        head += f" · саундчек {fmt_time(soundcheck_datetime)}"
    lines = [f"🎵 {event_title}", head]
    if rehearsal_datetime is not None:
        lines.append(f"🥁 Репетиция: {fmt_datetime(rehearsal_datetime)}")
    lines.append(f"🎧 Роль: {_roles_line(role_names)}")
    lines.append("")
    lines.append("Сможешь служить?")
    return "\n".join(lines)


def receipt_message(
    *,
    event_title: str,
    service_datetime: datetime,
    status: str,
) -> str:
    """Однострочная «квитанция» после ответа (кнопки убираются)."""
    line = _STATUS_RECEIPT.get(EventAssignmentStatus(status), "Ответ принят")
    return f"🎵 {event_title} · {fmt_datetime(service_datetime)}\n{line}"


def withdrawn_message(
    *,
    member_name: str,
    role_names: list[str],
    status: str,
    comment: str | None,
    event_title: str,
    service_datetime: datetime,
) -> str:
    """Сообщение лидеру: участник отозвал согласие."""
    short = _STATUS_SHORT.get(EventAssignmentStatus(status), status)
    line2 = f"Сменил статус: {short}"
    if comment:
        line2 += f" · «{comment}»"
    return "\n".join(
        [
            f"⚠️ {member_name} — {_roles_line(role_names)}",
            line2,
            f"{event_title}, {fmt_datetime(service_datetime)}",
        ]
    )


def unconfirmed_reminder_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
) -> str:
    """Напоминание не ответившему участнику."""
    return "\n".join(
        [
            f"🔔 Ждём твой ответ — {event_title}",
            f"🗓 {fmt_datetime(service_datetime)} · 🎧 {_roles_line(role_names)}",
        ]
    )


def day_before_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
) -> str:
    """Напоминание за день до служения."""
    return "\n".join(
        [
            f"📅 Завтра — {event_title}",
            f"🗓 {fmt_datetime(service_datetime)} · 🎧 {_roles_line(role_names)}",
        ]
    )


def rehearsal_2h_message(
    *,
    event_title: str,
    prep_datetime: datetime,
    is_rehearsal: bool,
) -> str:
    """Напоминание за 2 часа до репетиции/саундчека."""
    what = "Репетиция" if is_rehearsal else "Саундчек"
    return "\n".join(
        [
            f"⏰ {what} через 2 часа",
            f"🎵 {event_title} · {fmt_time(prep_datetime)}",
        ]
    )


def review_materials_message(
    *,
    event_title: str,
    service_datetime: datetime,
) -> str:
    """Напоминание посмотреть разборы."""
    return "\n".join(
        [
            f"🎧 Не забудь разобрать материалы — {event_title}",
            f"🗓 {fmt_datetime(service_datetime)}",
        ]
    )


def announce_event_created(
    *,
    event_title: str,
    service_datetime: datetime,
) -> str:
    """Объявление команде: новое служение."""
    return f"🎵 Новое служение: {event_title}\n🗓 {fmt_datetime(service_datetime)}"


def announce_setlist_published(
    *,
    event_title: str,
    service_datetime: datetime,
) -> str:
    """Объявление команде: опубликован сет-лист."""
    return f"📋 Сет-лист готов — {event_title}\n🗓 {fmt_datetime(service_datetime)}"


def event_cancelled_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
) -> str:
    """Уведомление участнику: служение отменено."""
    return "\n".join(
        [
            f"❌ Служение отменено — {event_title}",
            f"🗓 {fmt_datetime(service_datetime)} · 🎧 {_roles_line(role_names)}",
        ]
    )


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
            f"🔑 Обновлён уровень доступа в команде «{team_name}»",
            f"Было: {_access_label(old_level)} → стало: {_access_label(new_level)}",
        ]
    )


def ownership_transferred_new_owner_message(*, team_name: str) -> str:
    """Уведомление новому владельцу команды."""
    return f"👑 Вы стали владельцем команды «{team_name}»"


def ownership_transferred_former_owner_message(*, team_name: str) -> str:
    """Уведомление бывшему владельцу команды."""
    return (
        f"👑 Владение командой «{team_name}» передано другому участнику. "
        "Ваш уровень доступа — участник."
    )
