import { getLastTeamId } from "@/lib/tokens";

/**
 * Текущая команда вне контекста `/t/:teamId`: последняя выбранная, иначе первая доступная.
 * Единый источник для навигации, Главной и профиля.
 */
export function resolveActiveTeamId(teamIds: string[]): string | null {
  const last = getLastTeamId();
  if (last && teamIds.includes(last)) return last;
  return teamIds[0] ?? null;
}
