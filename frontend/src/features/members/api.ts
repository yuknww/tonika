import type { MemberRead } from "@/features/events/types";
import type { MemberRolesUpdate } from "@/features/members/types";
import { api } from "@/lib/api";

export const membersApi = {
  list: (teamId: string) => api.get<MemberRead[]>(`/teams/${teamId}/members`),

  get: (teamId: string, membershipId: string) =>
    api.get<MemberRead>(`/teams/${teamId}/members/${membershipId}`),

  updateRoles: (teamId: string, membershipId: string, body: MemberRolesUpdate) =>
    api.patch<MemberRead>(`/teams/${teamId}/members/${membershipId}`, body),

  delete: (teamId: string, membershipId: string) =>
    api.delete<void>(`/teams/${teamId}/members/${membershipId}`),
};
