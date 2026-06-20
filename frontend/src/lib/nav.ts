import { Calendar, Home, Music, User } from "@/design/icons";
import { getLastTeamId } from "@/lib/tokens";

export interface NavItem {
  to: string;
  label: string;
  Icon: typeof Home;
  end?: boolean;
}

/** Четыре пункта навигации: Главная — личная `/`, остальное — в контексте команды. */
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
      { to: "/profile", label: "Профиль", Icon: User, end: true },
    ];
  }

  const base = `/t/${effectiveTeamId}`;
  return [
    { to: "/", label: "Главная", Icon: Home, end: true },
    { to: `${base}/services`, label: "Служения", Icon: Calendar },
    { to: `${base}/songs`, label: "Песни", Icon: Music },
    { to: "/profile", label: "Профиль", Icon: User },
  ];
}
