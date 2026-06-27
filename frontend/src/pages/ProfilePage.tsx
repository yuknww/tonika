import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ChevronGo, Eyebrow } from "@/design/ui";
import { TonikaSelect } from "@/components/TonikaSelect";
import { Bell, Drum } from "@/design/icons";
import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { useAuth } from "@/features/auth/AuthProvider";
import { useMyMembership } from "@/features/members/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import { UsageLimitsSection } from "@/features/usage/UsageLimitsSection";
import { useTeamUsage } from "@/features/usage/hooks";
import { getLastTeamId } from "@/lib/tokens";

export function ProfilePage() {
  const { user, logout, memberships } = useAuth();
  const { teams } = useTeam();
  const navigate = useNavigate();

  const defaultTeamId = useMemo(() => {
    const last = getLastTeamId();
    if (last && teams.some((t) => t.id === last)) return last;
    return teams[0]?.id ?? null;
  }, [teams]);

  const [usageTeamId, setUsageTeamId] = useState<string | null>(null);
  const activeTeamId = usageTeamId ?? defaultTeamId;
  const activeTeam = teams.find((t) => t.id === activeTeamId);
  const usageQuery = useTeamUsage(activeTeamId);
  const { myMember, isPending: myMemberPending } = useMyMembership(activeTeamId);

  const initial = user?.display_name?.charAt(0).toUpperCase() ?? "?";

  const handleLogout = async () => {
    await logout();
    navigate("/welcome", { replace: true });
  };

  return (
    <>
      <header className="animate-riseIn">
        <h1 className="font-display text-3xl text-ink md:text-4xl">Профиль</h1>
        <p className="mt-1 text-[15px] text-muted">Аккаунт и настройки</p>
      </header>

      <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-5 shadow-warm">
        <div className="flex items-center gap-4">
          <div className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full bg-ink font-display text-[2rem] leading-none text-paper shadow-warm">
            {initial}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl text-ink">{user?.display_name ?? "—"}</p>
            <p className="mt-0.5 truncate text-[13px] text-muted">
              {teams.length}{" "}
              {teams.length === 1 ? "команда" : teams.length < 5 ? "команды" : "команд"}
            </p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sageSoft px-2.5 py-1 text-[12px] font-semibold text-[#42562f]">
              Telegram подключён
            </span>
          </div>
        </div>
      </section>

      {teams.length > 1 && (
        <section className="animate-riseIn mt-5">
          <TonikaSelect
            label="Команда"
            value={activeTeamId ?? ""}
            onChange={setUsageTeamId}
            options={teams.map((team) => ({
              value: team.id,
              label: team.name,
            }))}
          />
        </section>
      )}

      {activeTeamId && usageQuery.isPending && (
        <ScreenLoading label="Загружаем лимиты…" />
      )}

      {activeTeamId && usageQuery.isError && (
        <ScreenError
          title="Не удалось загрузить лимиты"
          description={usageQuery.error?.message}
          action={
            <button
              type="button"
              onClick={() => void usageQuery.refetch()}
              className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
            >
              Повторить
            </button>
          }
        />
      )}

      {usageQuery.data && activeTeam && (
        <UsageLimitsSection usage={usageQuery.data} teamName={activeTeam.name} />
      )}

      <section className="animate-riseIn mt-7 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
        <div className="px-5 pb-2 pt-4">
          <Eyebrow>Настройки</Eyebrow>
        </div>

        {activeTeamId && activeTeam && (
          <button
            type="button"
            disabled={myMemberPending || !myMember}
            onClick={() => {
              if (!myMember) return;
              navigate(`/t/${activeTeamId}/members/${myMember.membership_id}`);
            }}
            className="flex w-full min-h-11 items-center gap-4 border-b border-lineSoft p-4 text-left transition hover:bg-paper active:scale-[0.98] disabled:opacity-50"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
              <Drum width={20} height={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">Мои функции</p>
              <p className="truncate text-[13px] text-muted">
                {myMemberPending
                  ? "Загружаем…"
                  : !myMember
                    ? "Нет доступа к команде"
                    : "На чём играю и пою в команде"}
              </p>
            </div>
            <ChevronGo />
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate("/profile/notifications")}
          className="flex w-full min-h-11 items-center gap-4 border-b border-lineSoft p-4 text-left transition hover:bg-paper active:scale-[0.98]"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
            <Bell width={20} height={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">Уведомления</p>
            <p className="truncate text-[13px] text-muted">Telegram, email и напоминания</p>
          </div>
          <ChevronGo />
        </button>

        <button
          type="button"
          onClick={() => navigate("/teams")}
          className="flex w-full min-h-11 items-center gap-4 p-4 text-left transition hover:bg-paper active:scale-[0.98]"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} width={20} height={20} aria-hidden>
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">Команды и роли</p>
            <p className="truncate text-[13px] text-muted">Переключение и создание</p>
          </div>
          <ChevronGo />
        </button>
      </section>

      <section className="animate-riseIn mt-7 rounded-4xl bg-ink p-5 shadow-warm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-display text-xl text-paper">Tonika Pro</p>
            <p className="mt-1 max-w-[280px] text-[13px] leading-snug text-paper/70">
              Больше участников и песен, расширенное хранилище и live mode без ограничений
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-ember/20 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-glow">
            Pro
          </span>
        </div>
        <ul className="mt-4 space-y-1.5 text-[13px] text-paper/80">
          <li>· до 50 участников и 500 песен</li>
          <li>· 10 ГБ материалов</li>
          <li>· приоритетная поддержка (скоро)</li>
        </ul>
        <button
          type="button"
          disabled
          className="mt-5 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ember/60 px-5 py-3 text-[15px] font-semibold text-white"
        >
          Оплата скоро — демо
        </button>
        {memberships.length > 0 && (
          <p className="mt-2 text-center text-[11px] text-paper/50">
            Текущий тариф команды — в блоке лимитов выше
          </p>
        )}
      </section>

      <div className="mt-7 flex justify-center pb-8">
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="min-h-11 text-[15px] font-semibold text-claret transition active:scale-95"
        >
          Выйти
        </button>
      </div>
    </>
  );
}
