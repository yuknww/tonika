/** Типы real-time событий (зеркало backend RealtimeEvent). */

export type RealtimeEventType =
  | "assignment.created"
  | "assignment.status_changed"
  | "assignment.withdrawn"
  | "membership.access_changed"
  | "membership.roles_changed"
  | "membership.joined"
  | "membership.removed"
  | "event.updated"
  | "event.cancelled"
  | "setlist.published"
  | "ownership.transferred";

export interface RealtimeEvent {
  type: RealtimeEventType;
  team_id: string;
  title: string;
  message?: string | null;
  href?: string | null;
  payload: Record<string, unknown>;
  actor_user_id?: string | null;
}
