import type {
  CoverageRead,
  EventCompositionRead,
  EventCompositionUpdate,
  SubstituteRead,
} from "@/features/leader/types";
import { api } from "@/lib/api";

export const leaderApi = {
  coverage: (teamId: string, eventId: string) =>
    api.get<CoverageRead>(`/teams/${teamId}/events/${eventId}/coverage`),

  composition: (teamId: string, eventId: string) =>
    api.get<EventCompositionRead>(`/teams/${teamId}/events/${eventId}/composition`),

  updateComposition: (teamId: string, eventId: string, payload: EventCompositionUpdate) =>
    api.put<EventCompositionRead>(
      `/teams/${teamId}/events/${eventId}/composition`,
      payload,
    ),

  substitutes: (teamId: string, eventId: string, teamRoleId?: string) => {
    const query = teamRoleId ? `?team_role_id=${teamRoleId}` : "";
    return api.get<SubstituteRead[]>(
      `/teams/${teamId}/events/${eventId}/substitutes${query}`,
    );
  },

  remindUnconfirmed: (teamId: string, eventId: string) =>
    api.post<void>(`/teams/${teamId}/events/${eventId}/remind-unconfirmed`, {}),
};
