import type {
  EventCreate,
  EventDetailRead,
  EventRead,
  EventUpdate,
  MemberRead,
  SeriesCreate,
  SetlistRead,
  SongRead,
} from "@/features/events/types";
import { ApiError, api } from "@/lib/api";

export const eventsApi = {
  list: (teamId: string) => api.get<EventRead[]>(`/teams/${teamId}/events`),
  detail: (teamId: string, eventId: string) =>
    api.get<EventDetailRead>(`/teams/${teamId}/events/${eventId}`),
  create: (teamId: string, payload: EventCreate) =>
    api.post<EventRead>(`/teams/${teamId}/events`, payload),
  update: (teamId: string, eventId: string, payload: EventUpdate) =>
    api.patch<EventRead>(`/teams/${teamId}/events/${eventId}`, payload),
  delete: (teamId: string, eventId: string) =>
    api.delete<void>(`/teams/${teamId}/events/${eventId}`),
  setlist: (teamId: string, eventId: string) =>
    api.get<SetlistRead>(`/teams/${teamId}/events/${eventId}/setlist`),
  /** GET setlist; null — сет-лист ещё не создан (404 по api.md). */
  async setlistForView(teamId: string, eventId: string): Promise<SetlistRead | null> {
    try {
      return await api.get<SetlistRead>(`/teams/${teamId}/events/${eventId}/setlist`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  },
  members: (teamId: string) => api.get<MemberRead[]>(`/teams/${teamId}/members`),
  songs: (teamId: string) => api.get<SongRead[]>(`/teams/${teamId}/songs`),
  createSeries: (teamId: string, payload: SeriesCreate) =>
    api.post<EventRead[]>(`/teams/${teamId}/events/series`, payload),
};
