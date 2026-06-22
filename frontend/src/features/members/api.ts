import type { MemberRead } from "@/features/events/types";
import { api } from "@/lib/api";

export const membersApi = {
  list: (teamId: string) => api.get<MemberRead[]>(`/teams/${teamId}/members`),

  get: (teamId: string, membershipId: string) =>
    api.get<MemberRead>(`/teams/${teamId}/members/${membershipId}`),
};
