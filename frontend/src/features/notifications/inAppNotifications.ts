import type { MembershipBrief } from "@/features/auth/types";
import type { MeHome, MePending, MeToLearn } from "@/features/me/types";
import { formatAccessLevel } from "@/lib/accessLevel";
import { formatPendingTitle } from "@/lib/dates";

export type InAppNotificationKind =
  | "pending_assignment"
  | "material_to_learn"
  | "access_level_changed";

export interface InAppNotificationPendingMeta {
  assignmentId: string;
  eventId: string;
  teamId: string;
}

export interface InAppNotification {
  id: string;
  kind: InAppNotificationKind;
  title: string;
  subtitle: string;
  teamName: string;
  href: string;
  sortKey: string;
  pending?: InAppNotificationPendingMeta;
  /** Для dismiss access_level_changed */
  teamId?: string;
  changedAt?: string;
}

const EMPTY_HOME: MeHome = {
  next_event: null,
  pending: [],
  week: [],
  to_learn: [],
};

function ackAccessNoticeKey(teamId: string): string {
  return `tonika:ack-access-notice:${teamId}`;
}

export function ackAccessNotice(teamId: string, changedAt: string): void {
  localStorage.setItem(ackAccessNoticeKey(teamId), changedAt);
}

function isAccessNoticeUnread(changedAt: string | null | undefined, teamId: string): boolean {
  if (!changedAt) return false;
  const ack = localStorage.getItem(ackAccessNoticeKey(teamId));
  if (!ack) return true;
  return changedAt > ack;
}

function pendingToNotification(item: MePending): InAppNotification {
  const roles = item.my_role_names.join(", ");
  return {
    id: `pending:${item.assignment_id}`,
    kind: "pending_assignment",
    title: "Подтвердите участие",
    subtitle: `${formatPendingTitle(item.service_datetime)} · ${item.title}${roles ? ` · ${roles}` : ""}`,
    teamName: item.team_name,
    href: `/t/${item.team_id}/events/${item.event_id}?confirm=maybe`,
    sortKey: item.service_datetime,
    pending: {
      assignmentId: item.assignment_id,
      eventId: item.event_id,
      teamId: item.team_id,
    },
  };
}

function toLearnToNotification(item: MeToLearn): InAppNotification {
  const rolePart = item.role_name ? ` · ${item.role_name}` : "";
  return {
    id: `learn:${item.material_id}`,
    kind: "material_to_learn",
    title: `Разбор: ${item.song_title}`,
    subtitle: item.title + rolePart,
    teamName: item.team_name,
    href: `/t/${item.team_id}/songs/${item.song_id}`,
    sortKey: item.song_title.toLowerCase(),
  };
}

function accessChangeToNotification(m: MembershipBrief): InAppNotification {
  return {
    id: `access:${m.team_id}:${m.access_level_changed_at}`,
    kind: "access_level_changed",
    title: "Обновлён уровень доступа",
    subtitle: `${m.team_name} · ${formatAccessLevel(m.access_level)}`,
    teamName: m.team_name,
    href: `/t/${m.team_id}/team`,
    sortKey: m.access_level_changed_at ?? "",
    teamId: m.team_id,
    changedAt: m.access_level_changed_at ?? undefined,
  };
}

/** Собирает in-app уведомления из агрегата `/me/home` и членств. */
export function buildInAppNotifications(
  home: MeHome | undefined,
  teamId?: string,
  memberships: MembershipBrief[] = [],
): InAppNotification[] {
  const data = home ?? EMPTY_HOME;

  const pending = teamId
    ? data.pending.filter((item) => item.team_id === teamId)
    : data.pending;
  const toLearn = teamId
    ? data.to_learn.filter((item) => item.team_id === teamId)
    : data.to_learn;

  const pendingItems = [...pending]
    .sort((a, b) => a.service_datetime.localeCompare(b.service_datetime))
    .map(pendingToNotification);

  const learnItems = [...toLearn]
    .sort((a, b) => a.song_title.localeCompare(b.song_title, "ru"))
    .map(toLearnToNotification);

  const accessItems = memberships
    .filter((m) => {
      if (teamId && m.team_id !== teamId) return false;
      return isAccessNoticeUnread(m.access_level_changed_at, m.team_id);
    })
    .map(accessChangeToNotification);

  return [...accessItems, ...pendingItems, ...learnItems];
}

/** Число уведомлений для badge на колокольчике. */
export function countInAppNotifications(
  home: MeHome | undefined,
  teamId?: string,
  memberships: MembershipBrief[] = [],
): number {
  return buildInAppNotifications(home, teamId, memberships).length;
}
