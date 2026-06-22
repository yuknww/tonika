import { useState } from "react";

import { Calendar } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { CreateSeriesPanel } from "@/features/events/CreateSeriesPanel";
import { useTeamEvents } from "@/features/events/hooks";
import type { ServicesScope } from "@/features/events/types";
import { ServiceEventCard, ServicesEmpty } from "@/features/services/ServiceEventCard";
import { ServicesCalendar } from "@/features/services/ServicesCalendar";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";
import { groupEventsByWeek, formatMonthYear } from "@/lib/dates";

const TABS: { id: ServicesScope; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "mine", label: "Мои" },
  { id: "rehearsals", label: "Репетиции" },
];

type ViewMode = "list" | "calendar";

/** Список служений команды (`GET /teams/:id/events`). */
export function ServicesPage() {
  const { teamId } = useTeam();
  const { memberships } = useAuth();
  const [scope, setScope] = useState<ServicesScope>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const { data: events, isPending, isError, error, refetch, myEventsByTeam } = useTeamEvents(
    teamId,
    scope,
  );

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

  const groups = groupEventsByWeek(events);

  return (
    <>
      <header className="animate-riseIn flex items-start justify-between gap-3">
        <div>
          {monthLabel && viewMode === "list" && <Eyebrow>{monthLabel}</Eyebrow>}
          <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Служения</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {viewMode === "calendar" ? "Календарь команды" : "Все даты и репетиции"}
          </p>
        </div>
      </header>

      <div className="mt-5 flex items-center gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setScope(tab.id)}
            className={`min-h-9 rounded-full px-4 py-1.5 text-[13px] font-semibold transition active:scale-95 ${
              scope === tab.id ? "bg-ink text-paper" : "text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setViewMode((m) => (m === "list" ? "calendar" : "list"))}
          className={`ml-auto grid h-9 w-9 place-items-center rounded-full border shadow-warm transition ${
            viewMode === "calendar"
              ? "border-ink bg-ink text-paper"
              : "border-line bg-card text-inkSoft hover:bg-paper"
          }`}
          aria-label={viewMode === "calendar" ? "Список" : "Календарь"}
          aria-pressed={viewMode === "calendar"}
        >
          <Calendar width={17} height={17} />
        </button>
      </div>

      {canManage && <CreateSeriesPanel teamId={teamId} />}

      {viewMode === "calendar" ? (
        events.length === 0 ? (
          <ServicesEmpty filterLabel={scope !== "all" ? TABS.find((t) => t.id === scope)?.label : undefined} />
        ) : (
          <ServicesCalendar events={events} teamId={teamId} />
        )
      ) : groups.length === 0 ? (
        <ServicesEmpty filterLabel={scope !== "all" ? TABS.find((t) => t.id === scope)?.label : undefined} />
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
