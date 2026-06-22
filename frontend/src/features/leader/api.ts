import type { CoverageRead, LeaderHomeRead, SubstituteRead } from "@/features/leader/types";
import { api } from "@/lib/api";

export const leaderApi = {
  leaderHome: (teamId: string) => api.get<LeaderHomeRead>(`/teams/${teamId}/leader-home`),

  coverage: (teamId: string, eventId: string) =>
    api.get<CoverageRead>(`/teams/${teamId}/events/${eventId}/coverage`),

  substitutes: (teamId: string, eventId: string, teamRoleId?: string) => {
    const query = teamRoleId ? `?team_role_id=${teamRoleId}` : "";
    return api.get<SubstituteRead[]>(
      `/teams/${teamId}/events/${eventId}/substitutes${query}`,
    );
  },

  remindUnconfirmed: (teamId: string, eventId: string) =>
    api.post<void>(`/teams/${teamId}/events/${eventId}/remind-unconfirmed`, {}),
};
