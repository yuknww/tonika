import { Calendar, Home, Music, User } from "@/design/icons";
import { getLastTeamId } from "@/lib/tokens";

export interface NavItem {
  to: string;
  label: string;
  Icon: typeof Home;
  end?: boolean;
}

export function buildNavItems(teamId: string | undefined): NavItem[] {
  const effectiveTeamId = teamId ?? getLastTeamId() ?? undefined;
  if (!effectiveTeamId) {
    return [{ to: "/profile", label: "Профиль", Icon: User, end: true }];
  }
  const base = `/t/${effectiveTeamId}`;
  return [
    { to: base, label: "Главная", Icon: Home, end: true },
    { to: `${base}/services`, label: "Служения", Icon: Calendar },
    { to: `${base}/songs`, label: "Песни", Icon: Music },
    { to: "/profile", label: "Профиль", Icon: User },
  ];
}
