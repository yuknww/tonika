import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { LeaderTeamNav } from "@/components/LeaderTeamNav";
import { Bell } from "@/design/icons";
import { ChevronGo } from "@/design/ui";
import { TeamSwitcherSheet } from "@/features/teams/TeamSwitcherSheet";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";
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

  if (!teamId) return null;

  const name = currentTeam?.name ?? "Команда";
  const avatarCls = teamAvatarClass(teamId);
  const showLeader = isLeaderPlus(currentTeam?.access_level ?? "");
  const leaderPath = `/t/${teamId}/leader`;
  const isLeaderMode = location.pathname.startsWith(leaderPath);
  const showTeamNav = isTeamSectionPath(location.pathname, teamId) || isLeaderMode;

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-paper/90 px-5 py-3 backdrop-blur md:px-8">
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
            {showLeader && (
              <Link
                to={leaderPath}
                aria-current={isLeaderMode ? "page" : undefined}
                className={`hidden min-h-11 items-center rounded-2xl px-3 text-[13px] font-semibold transition active:scale-[0.98] sm:inline-flex ${
                  isLeaderMode
                    ? "bg-ember text-white shadow-warm"
                    : "border border-line bg-card text-inkSoft hover:bg-paper"
                }`}
              >
                Режим лидера
              </Link>
            )}

            <button
              type="button"
              aria-label="Уведомления"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-card text-inkSoft shadow-warm transition hover:bg-paper active:scale-95"
            >
              <Bell width={20} height={20} />
            </button>
          </div>
        </div>

        {showLeader && !showTeamNav && (
          <div className="mx-auto mt-2 max-w-5xl sm:hidden">
            <Link
              to={leaderPath}
              aria-current={isLeaderMode ? "page" : undefined}
              className={`flex min-h-11 w-full items-center justify-center rounded-2xl text-[13px] font-semibold transition active:scale-[0.98] ${
                isLeaderMode
                  ? "bg-ember text-white shadow-warm"
                  : "border border-line bg-card text-inkSoft"
              }`}
            >
              Режим лидера
            </Link>
          </div>
        )}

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
