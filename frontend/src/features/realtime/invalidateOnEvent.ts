import type { QueryKey } from "@tanstack/react-query";

import type { RealtimeEvent } from "@/features/realtime/types";

/** Query keys для инвалидации после real-time события. */
export function queryKeysForRealtimeEvent(event: RealtimeEvent): QueryKey[] {
  const teamId = event.team_id;
  const eventId =
    typeof event.payload.event_id === "string" ? event.payload.event_id : undefined;

  const keys: QueryKey[] = [
    ["me"],
    ["me", "home"],
    ["teams"],
    ["teams", teamId, "members"],
    ["teams", teamId, "events"],
    ["teams", teamId, "leader-home"],
  ];

  if (eventId) {
    keys.push(
      ["teams", teamId, "events", eventId],
      ["teams", teamId, "events", eventId, "coverage"],
      ["teams", teamId, "events", eventId, "setlist"],
      ["teams", teamId, "events", eventId, "substitutes"],
    );
  }

  return keys;
}

/** Показывать ли всплывающий тост для события. */
export function shouldShowRealtimeToast(
  event: RealtimeEvent,
  currentUserId: string | undefined,
): boolean {
  if (!currentUserId) return false;
  if (event.actor_user_id === currentUserId) return false;

  const targetUserId =
    typeof event.payload.user_id === "string" ? event.payload.user_id : undefined;

  switch (event.type) {
    case "assignment.created":
    case "membership.access_changed":
    case "membership.roles_changed":
      return targetUserId === currentUserId;
    case "ownership.transferred": {
      const newOwner =
        typeof event.payload.new_owner_user_id === "string"
          ? event.payload.new_owner_user_id
          : undefined;
      const formerOwner =
        typeof event.payload.former_owner_user_id === "string"
          ? event.payload.former_owner_user_id
          : undefined;
      return currentUserId === newOwner || currentUserId === formerOwner;
    }
    default:
      return true;
  }
}

/** Текст тоста для события. */
export function toastMessageForEvent(event: RealtimeEvent): string {
  if (event.message) {
    return `${event.title}: ${event.message}`;
  }
  return event.title;
}
