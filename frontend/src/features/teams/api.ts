import { api } from "@/lib/api";
import type {
  InvitePreview,
  MembershipRead,
  TeamCreate,
  TeamRead,
  TeamSummary,
  TeamUpdate,
} from "@/features/teams/types";

export const teamsApi = {
  list: () => api.get<TeamSummary[]>("/teams"),
  create: (data: TeamCreate) => api.post<TeamRead>("/teams", data),
  update: (teamId: string, data: TeamUpdate) =>
    api.patch<TeamRead>(`/teams/${teamId}`, data),
  invitePreview: (token: string) => api.get<InvitePreview>(`/invites/${token}`),
  acceptInvite: (token: string) => api.post<MembershipRead>(`/invites/${token}/accept`, {}),
};
