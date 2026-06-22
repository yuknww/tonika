import { Link } from "react-router-dom";

import { LeaderTeamNav } from "@/components/LeaderTeamNav";
import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Bell, ChevronRight, Users } from "@/design/icons";
import { ChevronGo, Eyebrow, RoleChip } from "@/design/ui";
import { useLeaderHome } from "@/features/leader/hooks";
import type { CoverageRead } from "@/features/leader/types";
import type { EventRead } from "@/features/events/types";
import { formatDateTile, formatEventEyebrow, formatRelativeDays } from "@/lib/dates";

interface LeaderHomeContentProps {
  teamId: string;
}

/** Экран лидера: ближайшее событие и сводка явки. */
export function LeaderHomeContent({ teamId }: LeaderHomeContentProps) {
  const { data, isPending, isError, error, refetch } = useLeaderHome(teamId);

  if (isPending) {
    return <ScreenLoading label="Собираем сводку команды…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить экран лидера"
        description={error?.message}
        action={
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const home = data ?? { event: null, coverage: null };

  if (!home.event) {
    return (
      <>
        <LeaderHeader />
        <div className="mt-8">
          <ScreenEmpty
            title="Нет ближайших служений"
            description="Создайте событие в календаре команды — здесь появится сводка явки."
            action={
              <Link
                to={`/t/${teamId}/services`}
                className="inline-flex rounded-2xl bg-ember px-5 py-3 text-[15px] font-semibold text-white shadow-glow"
              >
                К служениям
              </Link>
            }
          />
        </div>
      </>
    );
  }

  return (
    <>
      <LeaderHeader />
      <div className="mt-5">
        <LeaderTeamNav />
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <NextEventHero event={home.event} teamId={teamId} coverage={home.coverage} />
        <CoverageSummary
          teamId={teamId}
          eventId={home.event.id}
          coverage={home.coverage}
        />
      </div>
    </>
  );
}

function LeaderHeader() {
  return (
    <header className="animate-riseIn">
      <Eyebrow>Режим лидера</Eyebrow>
      <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Сбор команды</h1>
      <p className="mt-1 text-[14px] text-muted">Явка, назначения и замены на ближайшее служение</p>
    </header>
  );
}

function NextEventHero({
  event,
  teamId,
  coverage,
}: {
  event: EventRead;
  teamId: string;
  coverage: CoverageRead | null;
}) {
  const tile = formatDateTile(event.service_datetime);
  const unclosed = coverage?.roles.filter((r) => !r.is_closed) ?? [];

  return (
    <section className="animate-riseIn overflow-hidden rounded-4xl bg-gradient-to-b from-stage2 to-stage p-6 text-stageText shadow-warmLg md:p-7">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-glow">
          <span className="h-1.5 w-1.5 rounded-full bg-glow animate-pulseDot" aria-hidden />
          Ближайшее
        </span>
        <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
          {formatRelativeDays(event.service_datetime)}
        </span>
      </div>

      <div className="mt-5 flex gap-4">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 font-display text-paper">
          <span className="text-[11px] leading-none opacity-80">{tile.day}</span>
          <span className="text-xl leading-none">{tile.date}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
            {formatEventEyebrow(event.service_datetime)}
          </p>
          <h2 className="mt-1 font-display text-[2.1rem] leading-[1.05] text-balance">{event.title}</h2>
          {event.location && (
            <p className="mt-1 truncate text-[13px] text-stageDim">{event.location}</p>
          )}
        </div>
      </div>

      {coverage && (
        <div className="mt-5 flex flex-wrap gap-2">
          <StatBadge label="подтвердили" value={coverage.counts.confirmed ?? 0} tone="sage" />
          <StatBadge label="не ответили" value={coverage.unconfirmed.length} tone="ember" />
          {unclosed.length > 0 && (
            <StatBadge label="функций открыто" value={unclosed.length} tone="claret" />
          )}
        </div>
      )}

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Link
          to={`/t/${teamId}/events/${event.id}/coverage`}
          className="flex items-center justify-center gap-2 rounded-2xl bg-ember px-4 py-3.5 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98]"
        >
          <Users width={17} height={17} />
          Явка
        </Link>
        <Link
          to={`/t/${teamId}/events/${event.id}/assign`}
          className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-4 py-3.5 text-[15px] font-semibold text-stageText transition active:scale-[0.98] hover:bg-white/15"
        >
          Назначить
          <ChevronRight width={17} height={17} />
        </Link>
      </div>

      <Link
        to={`/t/${teamId}/events/${event.id}`}
        className="mt-3 flex w-full items-center justify-center gap-1 text-[13px] font-semibold text-glow transition hover:text-stageText"
      >
        Открыть служение
        <ChevronGo />
      </Link>
    </section>
  );
}

function StatBadge({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "sage" | "ember" | "claret";
}) {
  const cls =
    tone === "sage"
      ? "bg-sage/20 text-sageSoft"
      : tone === "ember"
        ? "bg-glow/20 text-glow"
        : "bg-claret/25 text-claretSoft";
  return (
    <span className={`rounded-full px-3 py-1 text-[12px] font-semibold ${cls}`}>
      {value} {label}
    </span>
  );
}

function CoverageSummary({
  teamId,
  eventId,
  coverage,
}: {
  teamId: string;
  eventId: string;
  coverage: CoverageRead | null;
}) {
  if (!coverage) {
    return (
      <section className="rounded-4xl border border-line bg-card p-5 shadow-warm">
        <p className="text-[14px] text-muted">Сводка явки недоступна.</p>
      </section>
    );
  }

  const unclosed = coverage.roles.filter((r) => !r.is_closed);

  return (
    <div className="grid gap-5">
      {coverage.unconfirmed.length > 0 && (
        <section className="rounded-4xl border border-line bg-card p-5 shadow-warm">
          <div className="flex items-center gap-2">
            <Bell width={18} height={18} className="text-emberStrong" />
            <h3 className="font-display text-xl text-ink">Не ответили</h3>
          </div>
          <ul className="mt-3 space-y-1">
            {coverage.unconfirmed.map((name) => (
              <li key={name} className="rounded-2xl bg-paper px-3 py-2 text-[14px] font-semibold text-ink">
                {name}
              </li>
            ))}
          </ul>
          <Link
            to={`/t/${teamId}/events/${eventId}/coverage`}
            className="mt-4 flex w-full items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3 text-[14px] font-semibold text-ink transition hover:bg-emberSoft"
          >
            Открыть явку
            <ChevronGo />
          </Link>
        </section>
      )}

      {unclosed.length > 0 && (
        <section className="rounded-4xl border border-claretSoft bg-claretSoft/20 p-5 shadow-warm">
          <h3 className="font-display text-xl text-claret">Незакрытые функции</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {unclosed.map((role) => (
              <RoleChip key={role.team_role_id}>{role.name}</RoleChip>
            ))}
          </div>
          <Link
            to={`/t/${teamId}/events/${eventId}/assign`}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-claret px-4 py-3 text-[14px] font-semibold text-white transition active:scale-[0.98]"
          >
            Позвать замену
          </Link>
        </section>
      )}

      {coverage.unconfirmed.length === 0 && unclosed.length === 0 && (
        <section className="rounded-4xl border border-sageSoft bg-sageSoft/40 p-5 shadow-warm">
          <p className="font-display text-xl text-[#42562f]">Команда собрана</p>
          <p className="mt-1 text-[14px] text-inkSoft">Все ответили, функции закрыты.</p>
        </section>
      )}
    </div>
  );
}
