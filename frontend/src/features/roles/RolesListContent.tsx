import { LeaderTeamNav } from "@/components/LeaderTeamNav";
import { PlanBadge } from "@/components/PlanBadge";
import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Eyebrow, RoleChip } from "@/design/ui";
import { useTeamRoles } from "@/features/leader/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";

interface RolesListContentProps {
  teamId: string;
}

/** Список функций команды (team_role) — read-only в MVP. */
export function RolesListContent({ teamId }: RolesListContentProps) {
  const { currentTeam } = useTeam();
  const { data, isPending, isError, error, refetch } = useTeamRoles(teamId);
  const leaderPlus = isLeaderPlus(currentTeam?.access_level ?? "");

  if (isPending) {
    return <ScreenLoading label="Загружаем функции…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить функции"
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

  const roles = data ?? [];

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>{roles.length} функций</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Функции команды</h1>
        <p className="mt-1 text-[14px] text-muted">
          Инструменты и роли в служении — барабаны, вокал, звук…
        </p>
      </header>

      {leaderPlus && (
        <div className="mt-5">
          <LeaderTeamNav />
        </div>
      )}

      {leaderPlus && (
        <p className="animate-riseIn mt-5 rounded-3xl border border-line bg-paper px-4 py-3 text-[13px] text-muted">
          Добавление и переименование функций — в плане. Сейчас доступен только просмотр
          стандартного набора.
        </p>
      )}

      {roles.length === 0 ? (
        <div className="mt-8">
          <ScreenEmpty
            title="Функции не найдены"
            description="При создании команды должен появиться стандартный набор — проверьте позже."
          />
        </div>
      ) : (
        <section className="animate-riseIn mt-6 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
          <ul>
            {roles.map((role, index) => (
              <li
                key={role.id}
                className={`flex min-h-[3.75rem] items-center justify-between gap-3 px-5 py-4 ${
                  index !== roles.length - 1 ? "border-b border-lineSoft" : ""
                }`}
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <RoleChip>{role.name}</RoleChip>
                  {role.is_default && (
                    <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold text-muted">
                      стандартная
                    </span>
                  )}
                </div>
                {leaderPlus && <PlanBadge />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
