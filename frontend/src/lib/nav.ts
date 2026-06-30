import { Calendar, Home, Music, User, Users } from "@/design/icons";
import { getLastTeamId } from "@/lib/tokens";

const TEAM_NAV_SUFFIXES = [
  "/team",
  "/members",
  "/roles",
  "/invites",
  "/settings/notifications",
] as const;

/** Подсветка таба «Команды» на экранах управления командой. */
export function isTeamNavActive(pathname: string, base: string): boolean {
  return TEAM_NAV_SUFFIXES.some(
    (suffix) => pathname === `${base}${suffix}` || pathname.startsWith(`${base}${suffix}/`),
  );
}

/** Подсветка таба «Песни» на библиотеке и карточке песни. */
export function isSongsNavActive(pathname: string, base: string): boolean {
  return pathname === `${base}/songs` || pathname.startsWith(`${base}/songs/`);
}

/** Подсветка таба «Служения» на списке и деталях событий. */
export function isServicesNavActive(pathname: string, base: string): boolean {
  return (
    pathname === `${base}/services` ||
    pathname.startsWith(`${base}/services/`) ||
    pathname === `${base}/events` ||
    pathname.startsWith(`${base}/events/`)
  );
}

export interface NavItem {
  to: string;
  label: string;
  Icon: typeof Home;
  end?: boolean;
  isActiveMatch?: (pathname: string) => boolean;
}

/** Активен ли пункт главного меню для текущего pathname. */
export function resolveNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.isActiveMatch) {
    return item.isActiveMatch(pathname);
  }
  if (item.end) {
    return pathname === item.to;
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function buildNavItems(
  teamId: string | undefined,
  membershipTeamIds: string[] = [],
): NavItem[] {
  const last = getLastTeamId();
  const effectiveTeamId =
    teamId ??
    (last && membershipTeamIds.includes(last) ? last : undefined) ??
    membershipTeamIds[0] ??
    undefined;

  if (!effectiveTeamId) {
    return [
      { to: "/", label: "Главная", Icon: Home, end: true },
      { to: "/teams", label: "Команды", Icon: Users },
      { to: "/profile", label: "Профиль", Icon: User, end: true },
    ];
  }

  const base = `/t/${effectiveTeamId}`;
  return [
    { to: "/", label: "Главная", Icon: Home, end: true },
    {
      to: `${base}/services`,
      label: "Служения",
      Icon: Calendar,
      isActiveMatch: (pathname) => isServicesNavActive(pathname, base),
    },
    {
      to: `${base}/songs`,
      label: "Песни",
      Icon: Music,
      isActiveMatch: (pathname) => isSongsNavActive(pathname, base),
    },
    {
      to: `${base}/team`,
      label: "Команды",
      Icon: Users,
      isActiveMatch: (pathname) => isTeamNavActive(pathname, base),
    },
    { to: "/profile", label: "Профиль", Icon: User },
  ];
}
