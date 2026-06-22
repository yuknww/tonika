import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import type { EventRead } from "@/features/events/types";
import {
  calendarDayNumber,
  formatCalendarMonth,
  formatTime,
  getMonthGrid,
  toDateKey,
} from "@/lib/dates";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

interface ServicesCalendarProps {
  events: EventRead[];
  teamId: string;
}

/** Месячный календарь служений с точками на датах событий. */
export function ServicesCalendar({ events, teamId }: ServicesCalendarProps) {
  const now = new Date();
  const [year, setYear] = useState(() => now.getFullYear());
  const [month, setMonth] = useState(() => now.getMonth());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventRead[]>();
    for (const event of events) {
      const key = toDateKey(event.service_datetime);
      const list = map.get(key) ?? [];
      list.push(event);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          new Date(a.service_datetime).getTime() - new Date(b.service_datetime).getTime(),
      );
    }
    return map;
  }, [events]);

  const cells = getMonthGrid(year, month);

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setSelectedKey(null);
  };

  const selectedEvents = selectedKey ? (eventsByDay.get(selectedKey) ?? []) : [];

  return (
    <section className="animate-riseIn mt-7">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition hover:bg-paper"
          aria-label="Предыдущий месяц"
        >
          ‹
        </button>
        <h2 className="font-display text-xl text-ink">{formatCalendarMonth(year, month)}</h2>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition hover:bg-paper"
          aria-label="Следующий месяц"
        >
          ›
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((label) => (
          <span
            key={label}
            className="py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted"
          >
            {label}
          </span>
        ))}

        {cells.map((cell) => {
          const cellYear = cell.getUTCFullYear();
          const cellMonth = cell.getUTCMonth();
          const day = cell.getUTCDate();
          const inMonth = cellMonth === month && cellYear === year;
          const iso = new Date(Date.UTC(cellYear, cellMonth, day, 12)).toISOString();
          const key = toDateKey(iso);
          const dayEvents = eventsByDay.get(key) ?? [];
          const isSelected = selectedKey === key;
          const isToday = key === toDateKey(now.toISOString());

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(dayEvents.length ? key : null)}
              disabled={!inMonth}
              className={`relative flex min-h-11 flex-col items-center justify-center rounded-2xl text-[14px] font-semibold transition ${
                !inMonth
                  ? "text-muted/30"
                  : isSelected
                    ? "bg-ink text-paper shadow-warm"
                    : isToday
                      ? "bg-emberSoft text-emberStrong"
                      : dayEvents.length
                        ? "bg-card text-ink hover:bg-paper"
                        : "text-inkSoft hover:bg-paper/60"
              }`}
            >
              {calendarDayNumber(cell)}
              {inMonth && dayEvents.length > 0 && (
                <span
                  className={`absolute bottom-1.5 h-1.5 w-1.5 rounded-full ${
                    isSelected ? "bg-glow" : "bg-ember"
                  }`}
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedEvents.length > 0 && (
        <ul className="mt-5 space-y-2">
          {selectedEvents.map((event) => (
            <li key={event.id}>
              <Link
                to={`/t/${teamId}/events/${event.id}`}
                className="flex items-center justify-between gap-3 rounded-3xl border border-line bg-card px-4 py-3 shadow-warm transition hover:bg-paper"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{event.title}</p>
                  <p className="text-[13px] text-muted">{formatTime(event.service_datetime)}</p>
                </div>
                <span className="shrink-0 text-muted">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
