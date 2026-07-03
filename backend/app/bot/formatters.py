"""Чистые функции форматирования сообщений и клавиатур бота.

Без сетевых вызовов и БД — только сборка текста/кнопок. Это упрощает тесты
(снапшоты текста) и держит UX-логику в одном месте.
"""

from __future__ import annotations

import html
from datetime import datetime
from zoneinfo import ZoneInfo

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.core.config import get_settings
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


def _esc(value: str) -> str:
    """Экранирует пользовательский текст для Telegram HTML."""
    return html.escape(value, quote=False)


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
    return ", ".join(_esc(name) for name in role_names) if role_names else "—"


def _location_line(location: str | None) -> str | None:
    if not location:
        return None
    return f"📍 {_esc(location)}"


def _public_app_url() -> str:
    return get_settings().public_app_url.rstrip("/")


def _web_app_available() -> bool:
    return _public_app_url().startswith("https://")


def open_site_button() -> InlineKeyboardButton:
    """Кнопка «Открыть» для групповых сообщений — обычная ссылка."""
    return InlineKeyboardButton(text="🌐 Открыть Tonika", url=_public_app_url())


def open_app_keyboard() -> InlineKeyboardMarkup | None:
    """Кнопка «Открыть Tonika» — Mini App (только личка, только HTTPS)."""
    if not _web_app_available():
        return None
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="📲 Открыть Tonika",
                    web_app=WebAppInfo(url=_public_app_url()),
                )
            ]
        ]
    )


def open_app_only_keyboard() -> InlineKeyboardMarkup | None:
    """Алиас для /start — только кнопка открытия приложения."""
    return open_app_keyboard()


def confirm_keyboard(assignment_id: str) -> InlineKeyboardMarkup:
    """Ряд inline-кнопок подтверждения участия + «Открыть»."""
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
    rows: list[list[InlineKeyboardButton]] = [buttons]
    open_row = open_app_keyboard()
    if open_row is not None:
        rows.extend(open_row.inline_keyboard)
    return InlineKeyboardMarkup(inline_keyboard=rows)


def group_open_keyboard() -> InlineKeyboardMarkup:
    """Клавиатура для групповых объявлений — ссылка на сайт."""
    return InlineKeyboardMarkup(inline_keyboard=[[open_site_button()]])


def assignment_message(
    *,
    event_title: str,
    team_name: str,
    service_datetime: datetime,
    soundcheck_datetime: datetime | None,
    rehearsal_datetime: datetime | None,
    role_names: list[str],
    location: str | None = None,
) -> str:
    """Сообщение о назначении участнику."""
    lines = [
        f"<b>🎵 {_esc(event_title)}</b>",
        f"Команда «{_esc(team_name)}»",
        "",
        f"🗓 Служение: {fmt_datetime(service_datetime)}",
    ]
    if soundcheck_datetime is not None:
        lines.append(f"🎤 Саундчек: {fmt_time(soundcheck_datetime)}")
    if rehearsal_datetime is not None:
        lines.append(f"🥁 Репетиция: {fmt_datetime(rehearsal_datetime)}")
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    lines.extend(
        [
            f"🎧 Твоя роль: {_roles_line(role_names)}",
            "",
            "Сможешь служить?",
        ]
    )
    return "\n".join(lines)


def receipt_message(
    *,
    event_title: str,
    service_datetime: datetime,
    status: str,
) -> str:
    """Квитанция после ответа (кнопки убираются)."""
    line = _STATUS_RECEIPT.get(EventAssignmentStatus(status), "Ответ принят")
    return f"<b>🎵 {_esc(event_title)}</b> · {fmt_datetime(service_datetime)}\n{line}"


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
    line2 = f"изменил ответ: {short}"
    if comment:
        line2 += f" · «{_esc(comment)}»"
    return "\n".join(
        [
            f"⚠️ Нужна замена — <b>{_esc(event_title)}</b>",
            f"{_esc(member_name)} ({_roles_line(role_names)}) {line2}",
            f"🗓 {fmt_datetime(service_datetime)}",
            "",
            "Найди замену в приложении.",
        ]
    )


def unconfirmed_reminder_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
    location: str | None = None,
) -> str:
    """Напоминание не ответившему участнику."""
    lines = [
        f"🔔 Не забудь ответить — <b>{_esc(event_title)}</b>",
        f"🗓 {fmt_datetime(service_datetime)} · 🎧 {_roles_line(role_names)}",
    ]
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    lines.extend(["", "Нажми один из вариантов ниже:"])
    return "\n".join(lines)


def day_before_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
    location: str | None = None,
) -> str:
    """Напоминание за день до служения."""
    lines = [
        f"📅 Завтра — <b>{_esc(event_title)}</b>",
        f"🗓 {fmt_datetime(service_datetime)} · 🎧 Твоя роль: {_roles_line(role_names)}",
    ]
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    return "\n".join(lines)


def rehearsal_2h_message(
    *,
    event_title: str,
    prep_datetime: datetime,
    is_rehearsal: bool,
    location: str | None = None,
) -> str:
    """Напоминание за 2 часа до репетиции/саундчека."""
    what = "Репетиция" if is_rehearsal else "Саундчек"
    lines = [
        f"⏰ {what} через 2 часа",
        f"<b>{_esc(event_title)}</b> · 🕐 {fmt_time(prep_datetime)}",
    ]
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    return "\n".join(lines)


def review_materials_message(
    *,
    event_title: str,
    service_datetime: datetime,
) -> str:
    """Напоминание посмотреть разборы."""
    return "\n".join(
        [
            f"🎧 Пора разобрать материалы — <b>{_esc(event_title)}</b>",
            f"🗓 Служение {fmt_datetime(service_datetime)}",
            "",
            "Открой песни и послушай оригиналы в приложении.",
        ]
    )


def announce_event_created(
    *,
    event_title: str,
    service_datetime: datetime,
    location: str | None = None,
) -> str:
    """Объявление команде: новое служение."""
    lines = [
        f"🎵 <b>Новое служение:</b> {_esc(event_title)}",
        f"🗓 {fmt_datetime(service_datetime)}",
    ]
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    return "\n".join(lines)


def announce_setlist_published(
    *,
    event_title: str,
    service_datetime: datetime,
    song_titles: list[str] | None = None,
) -> str:
    """Объявление команде: опубликован сет-лист."""
    lines = [
        f"📋 <b>Сет-лист готов</b> — {_esc(event_title)}",
        f"🗓 {fmt_datetime(service_datetime)}",
    ]
    if song_titles:
        lines.append("")
        lines.append("Поём:")
        lines.extend(f"• {_esc(title)}" for title in song_titles)
    return "\n".join(lines)


def group_day_before_message(
    *,
    event_title: str,
    service_datetime: datetime,
    is_rehearsal: bool,
    location: str | None = None,
    song_titles: list[str] | None = None,
) -> str:
    """Групповое напоминание за день до репетиции или служения."""
    if is_rehearsal:
        lines = [
            f"🥁 <b>Завтра репетиция</b> — {_esc(event_title)}",
            f"🗓 {fmt_datetime(service_datetime)}",
        ]
    else:
        lines = [
            f"🎶 <b>Завтра служение</b> — {_esc(event_title)}",
            f"🗓 {fmt_datetime(service_datetime)}",
        ]
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    if not is_rehearsal and song_titles:
        lines.append("")
        lines.append("Поём:")
        lines.extend(f"• {_esc(title)}" for title in song_titles)
    return "\n".join(lines)


def group_rehearsal_2h_message(
    *,
    event_title: str,
    prep_datetime: datetime,
    is_rehearsal: bool,
    location: str | None = None,
) -> str:
    """Групповое напоминание за 2 часа до репетиции/саундчека."""
    what = "Репетиция" if is_rehearsal else "Саундчек"
    lines = [
        f"⏰ <b>{what} через 2 часа</b>",
        f"{_esc(event_title)} · 🕐 {fmt_time(prep_datetime)}",
    ]
    loc = _location_line(location)
    if loc:
        lines.append(loc)
    return "\n".join(lines)


def event_cancelled_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
) -> str:
    """Уведомление участнику: служение отменено."""
    return "\n".join(
        [
            f"❌ Служение отменено — <b>{_esc(event_title)}</b>",
            f"🗓 Было: {fmt_datetime(service_datetime)} · 🎧 {_roles_line(role_names)}",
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
            f"🔑 Обновлён уровень доступа в команде «{_esc(team_name)}»",
            f"Было: {_access_label(old_level)} → стало: {_access_label(new_level)}",
        ]
    )


def ownership_transferred_new_owner_message(*, team_name: str) -> str:
    """Уведомление новому владельцу команды."""
    return f"👑 Вы стали владельцем команды «{_esc(team_name)}»"


def ownership_transferred_former_owner_message(*, team_name: str) -> str:
    """Уведомление бывшему владельцу команды."""
    return (
        f"👑 Владение командой «{_esc(team_name)}» передано другому участнику. "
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
