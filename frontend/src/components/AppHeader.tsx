import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { LeaderTeamNav } from "@/components/LeaderTeamNav";
import { NotificationBellButton } from "@/components/NotificationBellButton";
import { ChevronGo } from "@/design/ui";
import { TeamSwitcherSheet } from "@/features/teams/TeamSwitcherSheet";
import { useTeam } from "@/features/teams/TeamProvider";
import { teamAvatarClass, teamInitial } from "@/lib/teamAvatar";

function isTeamSectionPath(pathname: string, teamId: string): boolean {
  const base = `/t/${teamId}`;
  const teamPaths = [
    `${base}/team`,
    `${base}/members`,
    `${base}/roles`,
    `${base}/songs`,
    `${base}/invites`,
    `${base}/settings/notifications`,
  ];
  return teamPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Шапка экранов команды: переключатель команды и уведомления. */
export function AppHeader() {
  const { currentTeam, teamId } = useTeam();
  const location = useLocation();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Высота шапки уезжает: ряд вкладок команды переносится на узком экране, а на
  // части экранов шапки нет вовсе. Липкие панели внутри страниц не могут угадать
  // отступ константой — поэтому шапка сама публикует свою высоту.
  useEffect(() => {
    const header = headerRef.current;
    const root = document.documentElement;
    if (!header) {
      root.style.setProperty("--app-header-h", "0px");
      return;
    }

    const observer = new ResizeObserver(() => {
      root.style.setProperty("--app-header-h", `${Math.round(header.offsetHeight)}px`);
    });
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.setProperty("--app-header-h", "0px");
    };
  }, [teamId]);

  if (!teamId) return null;

  const name = currentTeam?.name ?? "Команда";
  const avatarCls = teamAvatarClass(teamId);
  const showTeamNav = isTeamSectionPath(location.pathname, teamId);

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-10 border-b border-line bg-paper/90 px-5 py-3 backdrop-blur md:px-8"
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 text-left transition active:scale-[0.98]"
          >
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg leading-none ${avatarCls}`}
            >
              {teamInitial(name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Команда
              </p>
              <p className="truncate font-semibold text-ink">{name}</p>
            </div>
            <ChevronGo />
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBellButton teamId={teamId} variant="square" />
          </div>
        </div>

        {showTeamNav && (
          <div className="mx-auto mt-3 max-w-5xl border-t border-lineSoft pt-3">
            <LeaderTeamNav />
          </div>
        )}
      </header>

      <TeamSwitcherSheet open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </>
  );
}
