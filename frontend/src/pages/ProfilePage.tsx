import { useNavigate } from "react-router-dom";

import { ChevronGo, Eyebrow } from "@/design/ui";
import { Bell } from "@/design/icons";
import { useAuth } from "@/features/auth/AuthProvider";
import { useTeam } from "@/features/teams/TeamProvider";

export function ProfilePage() {
  const { user, logout } = useAuth();
  const { teams } = useTeam();
  const navigate = useNavigate();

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

      <section className="animate-riseIn mt-7 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
        <div className="px-5 pb-2 pt-4">
          <Eyebrow>Настройки</Eyebrow>
        </div>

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
          className="flex w-full min-h-11 items-center gap-4 border-b border-lineSoft p-4 text-left transition hover:bg-paper active:scale-[0.98]"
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

        <div className="px-5 py-4">
          <p className="text-[13px] text-muted">
            Live mode и Pro — в этапе FE-4.
          </p>
        </div>
      </section>

      <section className="animate-riseIn mt-7 rounded-4xl bg-ink p-5 shadow-warm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-display text-xl text-paper">Tonika Pro</p>
            <p className="mt-1 max-w-[240px] text-[13px] leading-snug text-paper/70">
              Больше команд и live mode без лимитов
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-ember/20 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-glow">
            Pro
          </span>
        </div>
        <button
          type="button"
          className="mt-5 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ember px-5 py-3 text-[15px] font-semibold text-white shadow-glow transition active:scale-[0.98]"
        >
          Подробнее
        </button>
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
