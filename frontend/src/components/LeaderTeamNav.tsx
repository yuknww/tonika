import { Link, useLocation } from "react-router-dom";

import { Music, Users } from "@/design/icons";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";

interface NavLinkItem {
  to: string;
  label: string;
  icon?: "users" | "music";
}

function buildLinks(teamId: string, leaderPlus: boolean): NavLinkItem[] {
  const base = `/t/${teamId}`;
  const links: NavLinkItem[] = [
    { to: `${base}/team`, label: "Обзор", icon: "users" },
    { to: `${base}/members`, label: "Участники", icon: "users" },
    { to: `${base}/roles`, label: "Функции" },
    { to: `${base}/songs`, label: "Песни", icon: "music" },
  ];
  if (leaderPlus) {
    links.push(
      { to: `${base}/invites`, label: "Приглашения" },
      { to: `${base}/settings/notifications`, label: "Уведомления" },
    );
  }
  return links;
}

/** Горизонтальные ссылки управления командой (member+ / leader+). */
export function LeaderTeamNav() {
  const { teamId, currentTeam } = useTeam();
  const location = useLocation();

  if (!teamId) return null;

  const leaderPlus = isLeaderPlus(currentTeam?.access_level ?? "");
  const links = buildLinks(teamId, leaderPlus);

  const activePath = links
    .map((l) => l.to)
    .sort((a, b) => b.length - a.length)
    .find((path) => location.pathname === path || location.pathname.startsWith(`${path}/`));

  return (
    <nav
      aria-label="Управление командой"
      className="animate-riseIn -mx-1 flex gap-2 overflow-x-auto pb-1 no-scrollbar"
    >
      {links.map(({ to, label, icon }) => {
        const active = activePath === to;
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[13px] font-semibold transition active:scale-[0.98] ${
              active
                ? "bg-ember text-onAccent shadow-warm"
                : "border border-line bg-card text-inkSoft hover:bg-paper"
            }`}
          >
            {icon === "users" && <Users width={15} height={15} />}
            {icon === "music" && <Music width={15} height={15} />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
