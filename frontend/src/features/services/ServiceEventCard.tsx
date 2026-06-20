import { Link } from "react-router-dom";

import { ChevronRight } from "@/design/icons";
import { ChevronGo, StatusPill } from "@/design/ui";
import type { EventRead } from "@/features/events/types";
import type { MeEvent } from "@/features/me/types";
import { toUiStatus } from "@/lib/assignmentStatus";
import { formatDateTile, formatTime } from "@/lib/dates";

interface ServiceEventCardProps {
  event: EventRead;
  teamId: string;
  myEvent?: MeEvent;
}

/** Карточка служения в списке команды. */
export function ServiceEventCard({ event, teamId, myEvent }: ServiceEventCardProps) {
  const tile = formatDateTile(event.service_datetime);
  const tone = pickTone(event.type);
  const roleLabel = myEvent?.my_role_names.join(", ");

  return (
    <Link
      to={`/t/${teamId}/events/${event.id}`}
      className="flex w-full items-center gap-3.5 rounded-3xl border border-line bg-card p-3.5 text-left shadow-warm transition hover:-translate-y-0.5 hover:shadow-warmLg active:scale-[0.98]"
    >
      <DateTile day={tile.day} date={tile.date} tone={tone} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-semibold text-ink">{event.title}</p>
          <TypeBadge type={event.type} />
          {myEvent && <StatusPill status={toUiStatus(myEvent.my_status)} />}
        </div>
        <p className="mt-0.5 font-mono text-[12px] text-ember">{formatTime(event.service_datetime)}</p>
        {roleLabel && <p className="truncate text-[13px] text-muted">{roleLabel}</p>}
        {event.location && (
          <p className="truncate text-[12px] text-muted">{event.location}</p>
        )}
      </div>
      <ChevronGo />
    </Link>
  );
}

function DateTile({
  day,
  date,
  tone,
}: {
  day: string;
  date: string;
  tone: "ink" | "ember" | "claret";
}) {
  const cls =
    tone === "ink"
      ? "bg-ink text-paper"
      : tone === "claret"
        ? "bg-claretSoft text-claret"
        : "bg-emberSoft text-emberStrong";
  return (
    <div
      className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-display leading-none ${cls}`}
    >
      <span className="font-sans text-[11px] font-semibold uppercase">{day}</span>
      <span className="text-xl">{date}</span>
    </div>
  );
}

function TypeBadge({ type }: { type: string | null }) {
  if (type === "rehearsal") {
    return (
      <span className="shrink-0 rounded-full bg-sageSoft px-2.5 py-0.5 text-[11px] font-semibold text-[#42562f]">
        репетиция
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-emberSoft px-2.5 py-0.5 text-[11px] font-semibold text-emberStrong">
      служение
    </span>
  );
}

function pickTone(type: string | null): "ink" | "ember" | "claret" {
  if (type === "rehearsal") return "ember";
  return "ink";
}

/** Пустое состояние списка служений. */
export function ServicesEmpty({ filterLabel }: { filterLabel?: string }) {
  return (
    <div className="mt-16 flex flex-col items-center gap-3 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-emberSoft text-emberStrong">
        <ChevronRight width={24} height={24} />
      </span>
      <p className="font-semibold text-ink">Нет служений</p>
      <p className="text-[13px] text-muted">
        {filterLabel ? `Попробуй другой фильтр (${filterLabel})` : "Скоро появятся новые даты"}
      </p>
    </div>
  );
}
