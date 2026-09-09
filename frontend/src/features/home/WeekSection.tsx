import { Link } from "react-router-dom";

import { Calendar } from "@/design/icons";
import { ChevronGo } from "@/design/ui";
import type { MeEvent } from "@/features/me/types";
import { formatDateTile, formatTime } from "@/lib/dates";
import { getLastTeamId } from "@/lib/tokens";

interface WeekSectionProps {
  events: MeEvent[];
}

/** Блок «Моя неделя» — ближайшие события по всем командам. */
export function WeekSection({ events }: WeekSectionProps) {
  const calendarTeamId = getLastTeamId();

  if (events.length === 0) {
    return (
      <section className="mt-7">
        <h3 className="font-display text-2xl text-ink">Моя неделя</h3>
        <p className="mt-3 text-[14px] text-muted">На ближайшие две недели служений нет.</p>
      </section>
    );
  }

  return (
    <section className="mt-7">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-2xl text-ink">Моя неделя</h3>
        {calendarTeamId && (
          <Link
            to={`/t/${calendarTeamId}/services`}
            className="inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-emberStrong"
          >
            Календарь <Calendar width={15} height={15} />
          </Link>
        )}
      </div>

      <div className="mt-4 grid gap-2.5 md:grid-cols-3">
        {events.map((event) => (
          <WeekEventCard key={`${event.team_id}-${event.event_id}`} event={event} />
        ))}
      </div>
    </section>
  );
}

function WeekEventCard({ event }: { event: MeEvent }) {
  const tile = formatDateTile(event.service_datetime);
  const tone = pickTone(event.type);
  const roles = event.my_role_names.join(", ") || "—";

  return (
    <Link
      to={`/t/${event.team_id}/events/${event.event_id}`}
      className="group flex items-center gap-4 rounded-3xl border border-line bg-card p-3.5 text-left shadow-warm transition hover:-translate-y-0.5 hover:shadow-warmLg md:flex-col md:items-start md:gap-3"
    >
      <div
        className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-display leading-none ${tone}`}
      >
        <span className="text-[11px] font-sans font-semibold uppercase">{tile.day}</span>
        <span className="text-xl">{tile.date}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink">{event.title}</p>
        <p className="truncate text-[13px] text-muted">
          {event.team_name} · {roles}
        </p>
        <p className="mt-1 font-mono text-[12px] text-emberStrong">{formatTime(event.service_datetime)}</p>
      </div>
      <ChevronGo />
    </Link>
  );
}

function pickTone(type: string | null): string {
  if (type === "rehearsal") return "bg-emberSoft text-emberStrong";
  if (type === "service") return "bg-ink text-paper";
  return "bg-claretSoft text-claret";
}
