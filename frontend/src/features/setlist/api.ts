import type { SetlistItemRead, SetlistRead } from "@/features/events/types";
import { api } from "@/lib/api";

import type {
  MoveDirection,
  SetlistItemCreate,
  SetlistItemUpdate,
  SetlistUpdate,
} from "@/features/setlist/types";

function setlistPath(teamId: string, eventId: string): string {
  return `/teams/${teamId}/events/${eventId}/setlist`;
}

export const setlistApi = {
  getOrCreate: (teamId: string, eventId: string) =>
    api.post<SetlistRead>(setlistPath(teamId, eventId), {}),

  update: (teamId: string, eventId: string, payload: SetlistUpdate) =>
    api.patch<SetlistRead>(setlistPath(teamId, eventId), payload),

  addItem: (teamId: string, eventId: string, payload: SetlistItemCreate) =>
    api.post<SetlistItemRead>(`${setlistPath(teamId, eventId)}/items`, payload),

  updateItem: (
    teamId: string,
    eventId: string,
    itemId: string,
    payload: SetlistItemUpdate,
  ) => api.patch<SetlistItemRead>(`${setlistPath(teamId, eventId)}/items/${itemId}`, payload),

  moveItem: (teamId: string, eventId: string, itemId: string, direction: MoveDirection) =>
    api.post<SetlistRead>(`${setlistPath(teamId, eventId)}/items/${itemId}/move`, {
      direction,
    }),
};
