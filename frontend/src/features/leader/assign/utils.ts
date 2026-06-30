import type { MemberRead } from "@/features/events/types";
import type { CoverageAssignmentRead, CoverageRead } from "@/features/leader/types";
import { formatRelativeDays } from "@/lib/dates";

/** Участники, доступные для функции и ещё не назначенные на событие. */
export function membersForRole(
  members: MemberRead[],
  roleId: string,
  assignedIds: Set<string>,
): MemberRead[] {
  return members
    .filter(
      (m) =>
        m.is_active &&
        !assignedIds.has(m.membership_id) &&
        m.roles.some((r) => r.team_role_id === roleId && r.is_available),
    )
    .sort((a, b) => {
      const aHas = a.last_served_at !== null;
      const bHas = b.last_served_at !== null;
      if (aHas !== bHas) return aHas ? 1 : -1;
      if (!a.last_served_at || !b.last_served_at) return 0;
      return new Date(a.last_served_at).getTime() - new Date(b.last_served_at).getTime();
    });
}

/** Доступные функции участника для назначения. */
export function availableRolesForMember(member: MemberRead) {
  return member.roles.filter((r) => r.is_available);
}

/** ID основной (или первой доступной) функции участника. */
export function primaryRoleId(member: MemberRead): string | null {
  const primary = member.roles.find((r) => r.kind === "primary" && r.is_available);
  if (primary) return primary.team_role_id;
  const first = member.roles.find((r) => r.is_available);
  return first?.team_role_id ?? null;
}

/** Назначения, включающие указанную функцию. */
export function assignmentsForRole(
  coverage: CoverageRead,
  roleId: string,
): CoverageAssignmentRead[] {
  return coverage.assignments.filter((a) => a.role_ids.includes(roleId));
}

/** Подпись «давно не служил» для участника. */
export function servedLabel(lastServedAt: string | null): string {
  return lastServedAt ? formatRelativeDays(lastServedAt) : "ещё не служил";
}
