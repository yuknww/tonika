import { Link } from "react-router-dom";

import { Check, Drum, Play } from "@/design/icons";
import { RoleChip, StatusPill } from "@/design/ui";
import type { MeEvent } from "@/features/me/types";
import { toUiStatus } from "@/lib/assignmentStatus";
import { formatDateTile, formatPendingTitle, formatRelativeDays } from "@/lib/dates";

interface NextEventCardProps {
  event: MeEvent;
}

/** Героическая карточка ближайшего служения на личной Главной. */
export function NextEventCard({ event }: NextEventCardProps) {
  const eventPath = `/t/${event.team_id}/events/${event.event_id}`;
  const tile = formatDateTile(event.service_datetime);
  const uiStatus = toUiStatus(event.my_status);

  return (
    <section className="animate-riseIn overflow-hidden rounded-4xl bg-card shadow-warmLg">
      <div className="p-6 md:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {formatRelativeDays(event.service_datetime)}
            </p>

            <h2 className="mt-2 font-sans text-[1.75rem] font-bold leading-tight text-ink">
              {formatPendingTitle(event.service_datetime)}
            </h2>

            <p className="mt-1.5 truncate text-[14px] text-muted">
              {event.title} · {event.team_name}
            </p>
          </div>

          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-ink font-display leading-none text-paper">
            <span className="text-[11px] font-sans font-semibold uppercase">{tile.day}</span>
            <span className="text-xl">{tile.date}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {event.my_role_names.map((role) => (
            <RoleChip key={role}>
              <Drum width={14} height={14} /> {role}
            </RoleChip>
          ))}
          {uiStatus === "going" ? (
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-sage">
              <Check width={14} height={14} strokeWidth={2.6} />
              Буду
            </span>
          ) : (
            <StatusPill status={uiStatus} />
          )}
        </div>
      </div>

      <div className="border-t border-lineSoft bg-paper/70 px-6 py-3.5 md:px-7">
        <Link
          to={eventPath}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
        >
          <Play width={17} height={17} /> Открыть сет-лист
        </Link>
      </div>
    </section>
  );
}
