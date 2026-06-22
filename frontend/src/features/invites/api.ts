import type { InviteCreate, InviteRead } from "@/features/invites/types";
import { api } from "@/lib/api";

export const invitesApi = {
  list: (teamId: string) => api.get<InviteRead[]>(`/teams/${teamId}/invites`),

  create: (teamId: string, data: InviteCreate) =>
    api.post<InviteRead>(`/teams/${teamId}/invites`, data),

  revoke: (teamId: string, inviteId: string) =>
    api.delete<void>(`/teams/${teamId}/invites/${inviteId}`),
};
