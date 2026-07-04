/** Форматирование дат и времени для UI (ru-RU, Europe/Moscow по умолчанию). */

const TZ = "Europe/Moscow";

const weekdayShort = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  weekday: "short",
});

const dayNum = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  day: "numeric",
});

const monthShort = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  month: "short",
});

const timeFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
});

const longDateFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const headerDateFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const monthYearFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  month: "long",
  year: "numeric",
});

function parseIso(iso: string): Date {
  return new Date(iso);
}

/** «Вс», «22», «июн» для плитки даты. */
export function formatDateTile(iso: string): { day: string; date: string; month: string } {
  const d = parseIso(iso);
  const day = weekdayShort.format(d).replace(".", "");
  const date = dayNum.format(d);
  const month = monthShort.format(d).replace(".", "");
  return { day: capitalize(day), date, month: capitalize(month) };
}

/** «11:00» */
export function formatTime(iso: string): string {
  return timeFmt.format(parseIso(iso));
}

/** «Вс · 22 июня · 11:00» */
export function formatEventEyebrow(iso: string): string {
  const d = parseIso(iso);
  const wd = weekdayShort.format(d).replace(".", "");
  const day = dayNum.format(d);
  const month = monthShort.format(d).replace(".", "");
  return `${capitalize(wd)} · ${day} ${month} · ${timeFmt.format(d)}`;
}

/** «Пятница, 18:45» */
export function formatPendingTitle(iso: string): string {
  const d = parseIso(iso);
  const wd = longDateFmt.formatToParts(d).find((p) => p.type === "weekday")?.value ?? "";
  return `${capitalize(wd)}, ${timeFmt.format(d)}`;
}

/** «через 2 дня» / «сегодня» / «завтра» */
export function formatRelativeDays(iso: string, now = new Date()): string {
  const target = parseIso(iso);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTarget = new Date(target);
  startOfTarget.setHours(0, 0, 0, 0);
  const diffMs = startOfTarget.getTime() - startOfToday.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "сегодня";
  if (diffDays === 1) return "завтра";
  if (diffDays === -1) return "вчера";
  if (diffDays > 1 && diffDays <= 7) return `через ${diffDays} ${pluralDays(diffDays)}`;
  if (diffDays < -1) return `${Math.abs(diffDays)} ${pluralDays(Math.abs(diffDays))} назад`;
  return formatEventEyebrow(iso);
}

/** «Четверг, 19 июня» для шапки */
export function formatHeaderDate(now = new Date()): string {
  return capitalize(headerDateFmt.format(now));
}

/** «Июнь 2026» */
export function formatMonthYear(iso: string): string {
  return capitalize(monthYearFmt.format(parseIso(iso)));
}

const fullDateFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TZ,
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** «12 сентября 2026» */
export function formatFullDate(iso: string): string {
  return fullDateFmt.format(parseIso(iso));
}

export function groupEventsByWeek<T extends { service_datetime: string }>(
  events: T[],
  now = new Date(),
): { label: string; events: T[] }[] {
  const startOfWeek = new Date(now);
  startOfWeek.setHours(0, 0, 0, 0);
  const day = startOfWeek.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  startOfWeek.setDate(startOfWeek.getDate() + mondayOffset);

  const endThisWeek = new Date(startOfWeek);
  endThisWeek.setDate(endThisWeek.getDate() + 7);

  const endNextWeek = new Date(endThisWeek);
  endNextWeek.setDate(endNextWeek.getDate() + 7);

  const thisWeek: T[] = [];
  const nextWeek: T[] = [];
  const later: T[] = [];

  for (const event of events) {
    const dt = parseIso(event.service_datetime);
    if (dt < endThisWeek) {
      thisWeek.push(event);
    } else if (dt < endNextWeek) {
      nextWeek.push(event);
    } else {
      later.push(event);
    }
  }

  const groups: { label: string; events: T[] }[] = [];
  if (thisWeek.length) groups.push({ label: "Эта неделя", events: thisWeek });
  if (nextWeek.length) groups.push({ label: "Следующая неделя", events: nextWeek });
  if (later.length) groups.push({ label: "Позже", events: later });
  return groups;
}

/** Группировка прошедших событий по месяцу (новые сверху). */
export function groupPastEventsByMonth<T extends { service_datetime: string }>(
  events: T[],
): { label: string; events: T[] }[] {
  const groups: { label: string; events: T[] }[] = [];
  const byLabel = new Map<string, T[]>();

  for (const event of events) {
    const label = formatMonthYear(event.service_datetime);
    const bucket = byLabel.get(label);
    if (bucket) {
      bucket.push(event);
    } else {
      byLabel.set(label, [event]);
    }
  }

  for (const [label, bucket] of byLabel) {
    groups.push({ label, events: bucket });
  }

  return groups;
}

/** Ключ дня в Europe/Moscow: «2026-06-22». */
export function toDateKey(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parseIso(iso));
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** «Июнь 2026» для шапки календаря. */
export function formatCalendarMonth(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 1));
  return capitalize(monthYearFmt.format(d));
}

/** Сетка календаря: 42 ячейки (пн–вс), включая соседние месяцы. */
export function getMonthGrid(year: number, month: number): Date[] {
  const first = new Date(Date.UTC(year, month, 1));
  const startDay = first.getUTCDay();
  const mondayOffset = startDay === 0 ? -6 : 1 - startDay;
  const start = new Date(first);
  start.setUTCDate(start.getUTCDate() + mondayOffset);

  const cells: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cell = new Date(start);
    cell.setUTCDate(start.getUTCDate() + i);
    cells.push(cell);
  }
  return cells;
}

/** Число месяца в MSK. */
export function calendarDayNumber(date: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, day: "numeric" }).format(date),
  );
}

/** Месяц (0–11) даты в MSK. */
export function calendarMonthIndex(date: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "numeric" }).format(date),
  ) - 1;
}

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function pluralDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return "дней";
  if (mod10 === 1) return "день";
  if (mod10 >= 2 && mod10 <= 4) return "дня";
  return "дней";
}
