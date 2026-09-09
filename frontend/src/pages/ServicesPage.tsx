import { useEffect, useState } from "react";

import { Calendar } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { ToastBanner } from "@/components/ToastBanner";
import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ServicesCreateSheet } from "@/features/events/ServicesCreateSheet";
import { useTeamEvents } from "@/features/events/hooks";
import type { ServicesScope, ServicesTimeRange } from "@/features/events/types";
import { ServiceEventCard, ServicesEmpty } from "@/features/services/ServiceEventCard";
import { ServicesCalendar } from "@/features/services/ServicesCalendar";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";
import { groupEventsByWeek, groupPastEventsByMonth, formatMonthYear } from "@/lib/dates";

const TABS: { id: ServicesScope; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "mine", label: "Мои" },
  { id: "rehearsals", label: "Репетиции" },
];

const TIME_TABS: { id: ServicesTimeRange; label: string }[] = [
  { id: "upcoming", label: "Будущие" },
  { id: "past", label: "Прошедшие" },
];

type ViewMode = "list" | "calendar";

/** Список служений команды (`GET /teams/:id/events`). */
export function ServicesPage() {
  const { teamId } = useTeam();
  const { memberships } = useAuth();
  const [scope, setScope] = useState<ServicesScope>("all");
  const [timeRange, setTimeRange] = useState<ServicesTimeRange>("upcoming");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [createOpen, setCreateOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const { data: events, isPending, isError, error, refetch, myEventsByTeam } = useTeamEvents(
    teamId,
    scope,
    timeRange,
  );

  useEffect(() => {
    if (timeRange === "past" && scope === "mine") {
      setScope("all");
    }
  }, [timeRange, scope]);

  const accessLevel = memberships.find((m) => m.team_id === teamId)?.access_level ?? "member";
  const canManage = isLeaderPlus(accessLevel);

  const monthLabel =
    events.length > 0 ? formatMonthYear(events[0]?.service_datetime ?? new Date().toISOString()) : "";

  if (!teamId) {
    return null;
  }

  if (isPending) {
    return <ScreenLoading label="Загружаем служения…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить служения"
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

  const groups =
    timeRange === "past" ? groupPastEventsByMonth(events) : groupEventsByWeek(events);

  // Пусто из-за фильтра или служений нет вовсе — от этого зависит текст и действие.
  const isFiltered = scope !== "all" || timeRange === "past";
  const filterLabel = isFiltered
    ? [timeRange === "past" ? "Прошедшие" : null, scope !== "all" ? TABS.find((t) => t.id === scope)?.label : null]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  const resetFilters = () => {
    setScope("all");
    setTimeRange("upcoming");
  };
  const emptyProps = {
    filterLabel,
    onResetFilters: isFiltered ? resetFilters : undefined,
    onCreate: canManage ? () => setCreateOpen(true) : undefined,
  };

  return (
    <>
      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}

      <header className="animate-riseIn flex items-start justify-between gap-3">
        <div>
          {monthLabel && viewMode === "list" && <Eyebrow>{monthLabel}</Eyebrow>}
          <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Служения</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {viewMode === "calendar" ? "Календарь команды" : "Все даты и репетиции"}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-1 flex shrink-0 items-center gap-2 rounded-2xl bg-ink px-4 py-2.5 text-[13px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
          >
            <span className="text-lg leading-none" aria-hidden>
              +
            </span>
            <span className="hidden sm:inline">Создать</span>
          </button>
        )}
      </header>

      {/* Одна панель фильтров: период — сегмент, охват — чипы, справа переключатель вида.
          На узком экране группы переносятся на вторую строку, а не уезжают в скролл. */}
      <div className="animate-riseIn mt-5 flex flex-wrap items-center gap-2 rounded-3xl border border-line bg-card p-2 shadow-warm">
        <div className="flex shrink-0 items-center gap-1 rounded-full bg-paper p-1">
          {TIME_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTimeRange(tab.id)}
              aria-pressed={timeRange === tab.id}
              className={`min-h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-95 ${
                timeRange === tab.id ? "bg-card text-ink shadow-warm" : "text-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="hidden h-6 w-px shrink-0 bg-lineSoft sm:block" aria-hidden />

        <div className="flex shrink-0 items-center gap-1">
          {TABS.map((tab) => {
            const disabled = timeRange === "past" && tab.id === "mine";
            return (
              <button
                key={tab.id}
                type="button"
                disabled={disabled}
                title={disabled ? "Для прошедших служений фильтр «Мои» недоступен" : undefined}
                onClick={() => setScope(tab.id)}
                aria-pressed={scope === tab.id}
                className={`min-h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-95 ${
                  scope === tab.id ? "bg-ink text-paper" : "text-muted hover:bg-paper hover:text-ink"
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setViewMode((m) => (m === "list" ? "calendar" : "list"))}
          className={`ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-95 ${
            viewMode === "calendar"
              ? "border-ink bg-ink text-paper"
              : "border-line bg-card text-inkSoft hover:bg-paper"
          }`}
          aria-label={viewMode === "calendar" ? "Показать списком" : "Показать календарём"}
          aria-pressed={viewMode === "calendar"}
        >
          <Calendar width={17} height={17} />
        </button>
      </div>

      {canManage && (
        <ServicesCreateSheet
          teamId={teamId}
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onSeriesSuccess={(count) => setToast(`Создано ${count} служений`)}
        />
      )}

      {viewMode === "calendar" ? (
        events.length === 0 ? (
          <ServicesEmpty {...emptyProps} />
        ) : (
          <ServicesCalendar events={events} teamId={teamId} />
        )
      ) : groups.length === 0 ? (
        <ServicesEmpty {...emptyProps} />
      ) : (
        <div className="mt-7 pb-8">
          {groups.map((group) => (
            <section key={group.label} className="animate-riseIn mb-7">
              <div className="mb-3 flex items-center gap-3">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {group.label}
                </span>
                <span className="h-px flex-1 bg-lineSoft" />
                <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[11px] font-bold text-emberStrong">
                  {group.events.length}
                </span>
              </div>
              <div className="grid gap-2.5 lg:grid-cols-2">
                {group.events.map((event) => (
                  <ServiceEventCard
                    key={event.id}
                    event={event}
                    teamId={teamId}
                    myEvent={myEventsByTeam.get(event.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
