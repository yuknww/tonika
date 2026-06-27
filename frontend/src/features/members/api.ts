import type { MemberRead } from "@/features/events/types";
import type { MemberRolesUpdate } from "@/features/members/types";
import { api } from "@/lib/api";

export const membersApi = {
  list: (teamId: string) => api.get<MemberRead[]>(`/teams/${teamId}/members`),

  get: (teamId: string, membershipId: string) =>
    api.get<MemberRead>(`/teams/${teamId}/members/${membershipId}`),

  updateRoles: (teamId: string, membershipId: string, body: MemberRolesUpdate) =>
    api.patch<MemberRead>(`/teams/${teamId}/members/${membershipId}`, body),

  updateAccess: (teamId: string, membershipId: string, accessLevel: string) =>
    api.patch<MemberRead>(`/teams/${teamId}/members/${membershipId}/access`, {
      access_level: accessLevel,
    }),

  transferOwnership: (teamId: string, membershipId: string) =>
    api.post<MemberRead>(`/teams/${teamId}/transfer-ownership`, {
      membership_id: membershipId,
    }),

  delete: (teamId: string, membershipId: string) =>
    api.delete<void>(`/teams/${teamId}/members/${membershipId}`),
};
