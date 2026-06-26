import type { MeHome, MePending, MeToLearn } from "@/features/me/types";
import { formatPendingTitle } from "@/lib/dates";

export type InAppNotificationKind = "pending_assignment" | "material_to_learn";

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
}

const EMPTY_HOME: MeHome = {
  next_event: null,
  pending: [],
  week: [],
  to_learn: [],
};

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

/** Собирает in-app уведомления из агрегата `/me/home`. */
export function buildInAppNotifications(
  home: MeHome | undefined,
  teamId?: string,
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

  return [...pendingItems, ...learnItems];
}

/** Число уведомлений для badge на колокольчике. */
export function countInAppNotifications(home: MeHome | undefined, teamId?: string): number {
  return buildInAppNotifications(home, teamId).length;
}
