import { Link } from "react-router-dom";

import { Eyebrow, Mark } from "@/design/ui";
import { NotificationBellButton } from "@/components/NotificationBellButton";
import { ScreenError, ScreenEmpty, ScreenLoading } from "@/components/ScreenState";
import { NextEventCard } from "@/features/home/NextEventCard";
import { PendingSection } from "@/features/home/PendingSection";
import { ToLearnSection } from "@/features/home/ToLearnSection";
import { WeekSection } from "@/features/home/WeekSection";
import { useMeHome } from "@/features/me/hooks";
import { useAuth } from "@/features/auth/AuthProvider";
import { formatHeaderDate } from "@/lib/dates";

/** Личная кросс-командная Главная (`GET /me/home`). */
export function HomePage() {
  const { user, memberships } = useAuth();
  const { data, isPending, isError, error, refetch } = useMeHome();

  const firstName = user?.display_name?.split(/\s+/)[0] ?? "друг";
  const teamCount = memberships.length;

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

  return (
    <>
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3 md:hidden">
          <Mark size={40} />
          <div>
            <p className="font-display text-xl leading-none text-ink">Привет, {firstName}</p>
            {teamCount === 0 ? (
              <Link to="/teams" className="mt-1 inline-block text-[13px] text-ember">
                Создайте первую команду
              </Link>
            ) : (
              <p className="mt-1 text-[13px] text-muted">
                {teamCount}{" "}
                {teamCount === 1 ? "команда" : teamCount < 5 ? "команды" : "команд"}
              </p>
            )}
          </div>
        </div>
        <div className="hidden md:block">
          <Eyebrow>{formatHeaderDate()}</Eyebrow>
          <h1 className="mt-1 font-display text-4xl text-ink">Мой день</h1>
        </div>
        <NotificationBellButton variant="round" />
      </header>

      {isEmpty ? (
        <div className="mt-8">
          <ScreenEmpty
            title="Пока тихо"
            description="Когда вас назначат на служение или добавят разбор — всё появится здесь."
          />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr] lg:items-start">
            {home.next_event ? (
              <NextEventCard event={home.next_event} />
            ) : (
              <section className="rounded-4xl border border-line bg-card p-6 shadow-warm">
                <p className="font-display text-xl text-ink">Нет ближайших служений</p>
                <p className="mt-2 text-[14px] text-muted">Загляните в календарь команды.</p>
              </section>
            )}
            <PendingSection items={home.pending} />
          </div>

          <WeekSection events={home.week} />
          <ToLearnSection items={home.to_learn} />
        </>
      )}
    </>
  );
}
