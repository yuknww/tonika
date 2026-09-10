"""Личные сообщения участнику: назначение, квитанция, напоминания, отказ, отмена служения."""

from __future__ import annotations

from datetime import datetime

from app.bot.formatters.text import esc, fmt_datetime, fmt_time, location_line, roles_line
from app.models.enums import EventAssignmentStatus

# Подписи статусов для квитанций и сообщений лидеру.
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
        f"<b>🎵 {esc(event_title)}</b>",
        f"Команда «{esc(team_name)}»",
        "",
        f"🗓 Служение: {fmt_datetime(service_datetime)}",
    ]
    if soundcheck_datetime is not None:
        lines.append(f"🎤 Саундчек: {fmt_time(soundcheck_datetime)}")
    if rehearsal_datetime is not None:
        lines.append(f"🥁 Репетиция: {fmt_datetime(rehearsal_datetime)}")
    loc = location_line(location)
    if loc:
        lines.append(loc)
    lines.extend(
        [
            f"🎧 Твоя роль: {roles_line(role_names)}",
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
    return f"<b>🎵 {esc(event_title)}</b> · {fmt_datetime(service_datetime)}\n{line}"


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
        line2 += f" · «{esc(comment)}»"
    return "\n".join(
        [
            f"⚠️ Нужна замена — <b>{esc(event_title)}</b>",
            f"{esc(member_name)} ({roles_line(role_names)}) {line2}",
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
        f"🔔 Не забудь ответить — <b>{esc(event_title)}</b>",
        f"🗓 {fmt_datetime(service_datetime)} · 🎧 {roles_line(role_names)}",
    ]
    loc = location_line(location)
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
        f"📅 Завтра — <b>{esc(event_title)}</b>",
        f"🗓 {fmt_datetime(service_datetime)} · 🎧 Твоя роль: {roles_line(role_names)}",
    ]
    loc = location_line(location)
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
        f"<b>{esc(event_title)}</b> · 🕐 {fmt_time(prep_datetime)}",
    ]
    loc = location_line(location)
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
            f"🎧 Пора разобрать материалы — <b>{esc(event_title)}</b>",
            f"🗓 Служение {fmt_datetime(service_datetime)}",
            "",
            "Открой песни и послушай оригиналы в приложении.",
        ]
    )


def event_cancelled_message(
    *,
    event_title: str,
    service_datetime: datetime,
    role_names: list[str],
) -> str:
    """Уведомление участнику: служение отменено."""
    return "\n".join(
        [
            f"❌ Служение отменено — <b>{esc(event_title)}</b>",
            f"🗓 Было: {fmt_datetime(service_datetime)} · 🎧 {roles_line(role_names)}",
        ]
    )
