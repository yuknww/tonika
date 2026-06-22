import type {
  EventDetailRead,
  EventRead,
  MemberRead,
  SeriesCreate,
  SetlistRead,
  SongRead,
} from "@/features/events/types";
import { api } from "@/lib/api";

export const eventsApi = {
  list: (teamId: string) => api.get<EventRead[]>(`/teams/${teamId}/events`),
  detail: (teamId: string, eventId: string) =>
    api.get<EventDetailRead>(`/teams/${teamId}/events/${eventId}`),
  setlist: (teamId: string, eventId: string) =>
    api.get<SetlistRead>(`/teams/${teamId}/events/${eventId}/setlist`),
  members: (teamId: string) => api.get<MemberRead[]>(`/teams/${teamId}/members`),
  songs: (teamId: string) => api.get<SongRead[]>(`/teams/${teamId}/songs`),
  createSeries: (teamId: string, payload: SeriesCreate) =>
    api.post<EventRead[]>(`/teams/${teamId}/events/series`, payload),
};
