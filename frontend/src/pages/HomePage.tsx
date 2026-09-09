import { useMemo } from "react";

import { Eyebrow, Mark } from "@/design/ui";
import { NotificationBellButton } from "@/components/NotificationBellButton";
import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { NextEventCard } from "@/features/home/NextEventCard";
import { NoUpcomingCard } from "@/features/home/NoUpcomingCard";
import { PendingSection } from "@/features/home/PendingSection";
import { StartTeamCard } from "@/features/home/StartTeamCard";
import { ToLearnSection } from "@/features/home/ToLearnSection";
import { WeekSection } from "@/features/home/WeekSection";
import { useMeHome } from "@/features/me/hooks";
import { useAuth } from "@/features/auth/AuthProvider";
import { isLeaderPlus } from "@/lib/accessLevel";
import { resolveActiveTeamId } from "@/lib/activeTeam";
import { formatHeaderDate } from "@/lib/dates";

/** Личная кросс-командная Главная (`GET /me/home`). */
export function HomePage() {
  const { user, memberships } = useAuth();
  const { data, isPending, isError, error, refetch } = useMeHome();

  const firstName = user?.display_name?.split(/\s+/)[0] ?? "друг";
  const teamCount = memberships.length;
  const hasTeams = teamCount > 0;

  // Команда для быстрых действий на пустой Главной — та же, что подсвечена в навигации.
  const activeTeamId = useMemo(
    () => resolveActiveTeamId(memberships.map((m) => m.team_id)),
    [memberships],
  );
  const canPlan = isLeaderPlus(
    memberships.find((m) => m.team_id === activeTeamId)?.access_level ?? "",
  );

  const header = (
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-3 md:hidden">
        <Mark size={40} />
        <div className="min-w-0">
          <h1 className="font-display text-xl leading-none text-ink">Привет, {firstName}</h1>
          <p className="mt-1 text-[13px] text-muted">
            {hasTeams
              ? `${teamCount} ${pluralTeams(teamCount)}`
              : "Добро пожаловать в Tonika"}
          </p>
        </div>
      </div>
      <div className="hidden md:block">
        <Eyebrow>{formatHeaderDate()}</Eyebrow>
        <h1 className="mt-1 font-display text-4xl text-ink">
          {hasTeams ? "Мой день" : "Добро пожаловать"}
        </h1>
      </div>
      <NotificationBellButton variant="round" />
    </header>
  );

  // Без команд показывать нечего: /me/home всё равно пуст — не мигаем скелетоном.
  if (!hasTeams) {
    return (
      <>
        {header}
        <div className="mt-6">
          <StartTeamCard />
        </div>
      </>
    );
  }

  if (isPending) {
    return <ScreenLoading label="Собираем ваш день…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить главную"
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

  const home = data ?? { next_event: null, pending: [], week: [], to_learn: [] };
  const isEmpty =
    !home.next_event && home.pending.length === 0 && home.week.length === 0 && home.to_learn.length === 0;

  if (isEmpty) {
    return (
      <>
        {header}
        <div className="mt-6">
          <NoUpcomingCard teamId={activeTeamId} canPlan={canPlan} />
        </div>
      </>
    );
  }

  return (
    <>
      {header}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        {home.next_event ? (
          <NextEventCard event={home.next_event} />
        ) : (
          <NoUpcomingCard teamId={activeTeamId} canPlan={canPlan} />
        )}
        <PendingSection items={home.pending} />
      </div>

      <WeekSection events={home.week} />
      <ToLearnSection items={home.to_learn} />
    </>
  );
}

function pluralTeams(count: number): string {
  if (count === 1) return "команда";
  return count < 5 ? "команды" : "команд";
}
