import { Link } from "react-router-dom";

import { Bell } from "@/design/icons";
import { ChevronGo } from "@/design/ui";
import { useTeam } from "@/features/teams/TeamProvider";
import { teamAvatarClass, teamInitial } from "@/lib/teamAvatar";

/** Шапка экранов команды: переключатель команды и уведомления. */
export function AppHeader() {
  const { currentTeam, teamId } = useTeam();

  if (!teamId) return null;

  const name = currentTeam?.name ?? "Команда";
  const avatarCls = teamAvatarClass(teamId);

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-paper/90 px-5 py-3 backdrop-blur md:px-8">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <Link
          to="/teams"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 transition active:scale-[0.98]"
        >
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg leading-none ${avatarCls}`}
          >
            {teamInitial(name)}
          </span>
          <div className="min-w-0 flex-1 text-left">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Команда
            </p>
            <p className="truncate font-semibold text-ink">{name}</p>
          </div>
          <ChevronGo />
        </Link>

        <button
          type="button"
          aria-label="Уведомления"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-card text-inkSoft shadow-warm transition hover:bg-paper active:scale-95"
        >
          <Bell width={20} height={20} />
        </button>
      </div>
    </header>
  );
}
