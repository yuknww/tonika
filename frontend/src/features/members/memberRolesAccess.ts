import { isLeaderPlus, isOwner } from "@/lib/accessLevel";
import type { MemberRead } from "@/features/events/types";

/** Может ли текущий пользователь редактировать функции участника. */
export function canEditMemberRoles(
  actorAccessLevel: string,
  member: MemberRead,
  isSelf: boolean,
): boolean {
  if (isSelf) return true;
  if (isOwner(actorAccessLevel)) return true;
  if (!isLeaderPlus(actorAccessLevel)) return false;
  return member.access_level !== "owner" && member.access_level !== "leader";
}

/** Может ли текущий пользователь удалить участника (не self-leave). */
export function canRemoveMember(
  actorAccessLevel: string,
  member: MemberRead,
  isSelf: boolean,
): boolean {
  if (isSelf) return false;
  if (isOwner(actorAccessLevel)) {
    return member.access_level !== "owner";
  }
  if (!isLeaderPlus(actorAccessLevel)) return false;
  return member.access_level !== "owner" && member.access_level !== "leader";
}

const SKIP_KEY_PREFIX = "tonika:roles-setup-skipped:";

export function rolesSetupSkipKey(teamId: string): string {
  return `${SKIP_KEY_PREFIX}${teamId}`;
}

export function markRolesSetupSkipped(teamId: string): void {
  try {
    sessionStorage.setItem(rolesSetupSkipKey(teamId), "1");
  } catch {
    /* sessionStorage недоступен */
  }
}

export function isRolesSetupSkipped(teamId: string): boolean {
  try {
    return sessionStorage.getItem(rolesSetupSkipKey(teamId)) === "1";
  } catch {
    return false;
  }
}

export function clearRolesSetupSkipped(teamId: string): void {
  try {
    sessionStorage.removeItem(rolesSetupSkipKey(teamId));
  } catch {
    /* sessionStorage недоступен */
  }
}
