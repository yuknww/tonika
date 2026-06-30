import type { QueryKey } from "@tanstack/react-query";

import type { RealtimeEvent } from "@/features/realtime/types";
import { formatAccessLevel } from "@/lib/accessLevel";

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
  if (event.type === "membership.access_changed") {
    let team =
      typeof event.payload.team_name === "string" ? event.payload.team_name : "";
    if (!team && event.message) {
      team = event.message.split(" · ")[0] ?? "";
    }
    let level =
      typeof event.payload.new_level === "string"
        ? formatAccessLevel(event.payload.new_level)
        : "";
    if (!level && event.message) {
      const rawLevel = event.message.split(" · ")[1];
      if (rawLevel) level = formatAccessLevel(rawLevel);
    }
    return `Ваш уровень доступа в «${team}»: ${level}`;
  }

  if (event.message) {
    return `${event.title}: ${event.message}`;
  }
  return event.title;
}
