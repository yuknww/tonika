import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ChevronGo, Eyebrow } from "@/design/ui";
import { teamsApi } from "@/features/teams/api";
import { formatAccessLevel, isLeaderPlus } from "@/lib/accessLevel";
import { teamAvatarClass, teamInitial } from "@/lib/teamAvatar";

export function TeamsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["teams"],
    queryFn: teamsApi.list,
  });

  if (isLoading) {
    return <ScreenLoading label="Загружаем команды…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить команды"
        description="Проверьте подключение к интернету и попробуйте снова."
        action={
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-2xl bg-ink px-5 py-3 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const teams = data ?? [];

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>
          {teams.length}{" "}
          {teams.length === 1 ? "команда" : teams.length < 5 ? "команды" : "команд"}
        </Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Мои команды</h1>
        <p className="mt-1.5 text-[15px] text-muted">Один аккаунт — разные служения и роли</p>
      </header>

      {teams.length === 0 ? (
        <div className="mt-8">
          <ScreenEmpty
            title="Пока нет команд"
            description="Создайте первую команду или примите приглашение по ссылке."
            action={
              <Link
                to="/teams/new"
                className="inline-flex min-h-11 items-center justify-center rounded-2xl bg-ink px-6 py-3 text-[15px] font-semibold text-paper shadow-warm"
              >
                Создать команду
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <section className="animate-riseIn mt-6 grid gap-4 md:grid-cols-2">
            {teams.map((team) => (
              <article
                key={team.id}
                className="rounded-3xl border border-line bg-card shadow-warm transition hover:-translate-y-0.5 hover:shadow-warmLg"
              >
                <Link
                  to={`/t/${team.id}/services`}
                  className="flex min-h-11 w-full items-center gap-4 p-4 text-left transition active:scale-[0.98]"
                >
                  <span
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-full font-display text-xl leading-none ${teamAvatarClass(team.id)}`}
                  >
                    {teamInitial(team.name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-ink">{team.name}</p>
                      {isLeaderPlus(team.access_level) && (
                        <span className="shrink-0 rounded-full bg-emberSoft px-2 py-0.5 text-[12px] font-semibold text-emberStrong">
                          {formatAccessLevel(team.access_level)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {team.city ?? "Город не указан"} · {formatAccessLevel(team.access_level)}
                    </p>
                  </div>

                  <ChevronGo />
                </Link>
                <div className="border-t border-lineSoft px-4 pb-3 pt-2">
                  <Link
                    to={`/t/${team.id}/team`}
                    className="text-[13px] font-semibold text-emberStrong transition hover:text-ember"
                  >
                    Управление командой →
                  </Link>
                </div>
              </article>
            ))}
          </section>

          <div className="mt-8 pb-10 md:flex md:justify-start">
            <Link
              to="/teams/new"
              className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-5 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98] md:w-auto md:px-8"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                width={18}
                height={18}
                aria-hidden
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              Создать ещё команду
            </Link>
          </div>
        </>
      )}
    </>
  );
}
