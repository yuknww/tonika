import { Link } from "react-router-dom";

import { Calendar, Plus } from "@/design/icons";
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
          {myEvent && <StatusPill status={toUiStatus(myEvent.my_status)} />}
        </div>
        <p className="mt-0.5 font-mono text-[12px] text-emberStrong">{formatTime(event.service_datetime)}</p>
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

function pickTone(type: string | null): "ink" | "ember" | "claret" {
  if (type === "rehearsal") return "ember";
  return "ink";
}

interface ServicesEmptyProps {
  /** Пусто из-за фильтра, а не потому что служений нет вовсе. */
  filterLabel?: string;
  onResetFilters?: () => void;
  /** Передаётся только для leader+ — тем, кто действительно может создать служение. */
  onCreate?: () => void;
}

/** Пустое состояние списка служений: объясняет причину и даёт выход. */
export function ServicesEmpty({ filterLabel, onResetFilters, onCreate }: ServicesEmptyProps) {
  const filtered = Boolean(filterLabel);

  return (
    <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-8 text-center shadow-warm">
      <span
        className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-paper text-muted"
        aria-hidden
      >
        <Calendar width={24} height={24} />
      </span>

      <p className="mt-4 font-display text-xl text-ink">
        {filtered ? "Под фильтр ничего не попало" : "Пока ни одного служения"}
      </p>

      <p className="mx-auto mt-2 max-w-[28rem] text-[14px] leading-relaxed text-muted">
        {filtered
          ? `В разделе «${filterLabel}» пусто — попробуйте другой фильтр.`
          : onCreate
            ? "Создайте первое: команда получит уведомление и сможет подтвердить участие."
            : "Как только лидер назначит даты, они появятся здесь."}
      </p>

      {filtered && onResetFilters && (
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-2xl border border-line bg-card px-5 py-3 text-[14px] font-semibold text-ink transition hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-[0.98]"
        >
          Сбросить фильтры
        </button>
      )}

      {!filtered && onCreate && (
        <button
          type="button"
          onClick={onCreate}
          className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-ink px-5 py-3 text-[15px] font-semibold text-paper shadow-warm transition hover:bg-inkSoft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-[0.98]"
        >
          <Plus width={17} height={17} />
          Создать служение
        </button>
      )}
    </section>
  );
}
