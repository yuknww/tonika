import { Link } from "react-router-dom";

import { Drum, Play, ChevronRight } from "@/design/icons";
import { StatusPill } from "@/design/ui";
import type { MeEvent } from "@/features/me/types";
import { toUiStatus } from "@/lib/assignmentStatus";
import { formatEventEyebrow, formatRelativeDays, formatTime } from "@/lib/dates";

interface NextEventCardProps {
  event: MeEvent;
}

/** Героическая карточка ближайшего служения на личной Главной. */
export function NextEventCard({ event }: NextEventCardProps) {
  const eventPath = `/t/${event.team_id}/events/${event.event_id}`;
  const soundcheck = event.soundcheck_datetime
    ? ` · саундчек ${formatTime(event.soundcheck_datetime)}`
    : "";

  return (
    <section className="animate-riseIn overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage text-stageText shadow-warmLg">
      <div className="p-6 md:p-7">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-glow">
            <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-glow" />
            Ближайшее
          </span>
          <span className="font-mono text-[13px] text-stageDim">
            {formatRelativeDays(event.service_datetime)}
          </span>
        </div>

        <p className="mt-2 text-[12px] font-semibold text-glow/90">{event.team_name}</p>

        <p className="mt-5 font-mono text-[13px] uppercase tracking-[0.14em] text-stageDim">
          {formatEventEyebrow(event.service_datetime)}
        </p>
        <h2 className="mt-1.5 font-display text-[2.1rem] leading-[1.05] text-balance">
          {event.title}
        </h2>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {event.my_role_names.map((role) => (
            <span
              key={role}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-stageText"
            >
              <Drum width={14} height={14} /> {role}
            </span>
          ))}
          <StatusPill status={toUiStatus(event.my_status)} withCheck />
          <span className="font-mono text-[12px] text-stageDim">
            {event.song_count} {pluralSongs(event.song_count)}
            {soundcheck}
          </span>
        </div>

        <div className="mt-7 flex gap-3">
          <Link
            to={eventPath}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98]"
          >
            <Play width={17} height={17} /> Открыть сет-лист
          </Link>
          <Link
            to={eventPath}
            aria-label="Подробнее о служении"
            className="grid h-[52px] w-[52px] place-items-center rounded-2xl bg-white/10 text-stageText transition active:scale-95"
          >
            <ChevronRight width={20} height={20} />
          </Link>
        </div>
      </div>
    </section>
  );
}

function pluralSongs(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return "песен";
  if (mod10 === 1) return "песня";
  if (mod10 >= 2 && mod10 <= 4) return "песни";
  return "песен";
}
