import { useState } from "react";
import { Link } from "react-router-dom";

import { ChevronGo } from "@/design/ui";
import { Calendar } from "@/design/icons";
import { useEventDetail, useTeamEventList } from "@/features/events/hooks";
import { RehearsalCreateSheet } from "@/features/events/RehearsalCreateSheet";
import type { EventRead } from "@/features/events/types";
import { formatEventEyebrow, formatTime } from "@/lib/dates";

interface ServiceRehearsalSectionProps {
  teamId: string;
  serviceEvent: EventRead;
  canManage: boolean;
}

/** Секция «Репетиции» на экране служения: список связанных репетиций + создание. */
export function ServiceRehearsalSection({
  teamId,
  serviceEvent,
  canManage,
}: ServiceRehearsalSectionProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const eventsQuery = useTeamEventList(teamId);
  const rehearsals = (eventsQuery.data ?? [])
    .filter((e) => e.type === "rehearsal" && e.service_event_id === serviceEvent.id)
    .sort(
      (a, b) =>
        new Date(a.service_datetime).getTime() - new Date(b.service_datetime).getTime(),
    );

  if (rehearsals.length === 0 && !canManage) return null;

  return (
    <section className="rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl text-ink">Репетиции</h3>
        {canManage && (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="rounded-2xl border border-line bg-paper px-3 py-1.5 text-[13px] font-semibold text-ink transition hover:bg-emberSoft"
          >
            Добавить
          </button>
        )}
      </div>

      {rehearsals.length === 0 ? (
        <p className="mt-3 text-[14px] text-muted">Репетиций пока нет.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rehearsals.map((r) => (
            <li key={r.id}>
              <Link
                to={`/t/${teamId}/events/${r.id}`}
                className="group flex items-center gap-3 rounded-3xl bg-paper p-3 transition hover:bg-emberSoft/60"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-emberSoft text-emberStrong">
                  <Calendar width={17} height={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-ink">
                    {formatEventEyebrow(r.service_datetime)} · {formatTime(r.service_datetime)}
                  </p>
                  {r.location && (
                    <p className="truncate text-[12px] text-muted">{r.location}</p>
                  )}
                </div>
                <ChevronGo />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <RehearsalCreateSheet
          teamId={teamId}
          serviceEventId={serviceEvent.id}
          defaultLocation={serviceEvent.location}
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
        />
      )}
    </section>
  );
}

/** Ссылка «К служению» на экране репетиции. */
export function RehearsalServiceLink({
  teamId,
  serviceEventId,
}: {
  teamId: string;
  serviceEventId: string;
}) {
  const serviceQuery = useEventDetail(teamId, serviceEventId);
  const service = serviceQuery.data;
  if (!service) return null;

  return (
    <Link
      to={`/t/${teamId}/events/${serviceEventId}`}
      className="group flex items-center gap-3 rounded-4xl border border-line bg-card p-4 shadow-warm transition hover:bg-paper"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ink text-paper">
        <Calendar width={17} height={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          К служению
        </p>
        <p className="truncate font-semibold text-ink">{service.title}</p>
        <p className="truncate text-[12px] text-muted">
          {formatEventEyebrow(service.service_datetime)} · {formatTime(service.service_datetime)}
        </p>
      </div>
      <ChevronGo />
    </Link>
  );
}
