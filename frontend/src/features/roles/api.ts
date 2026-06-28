import { api } from "@/lib/api";

export interface TeamRoleRead {
  id: string;
  name: string;
  is_default: boolean;
  sort_order: number;
}

export interface TeamRoleCreate {
  name: string;
}

export interface TeamRoleUpdate {
  name?: string;
}

export const rolesApi = {
  list: (teamId: string) => api.get<TeamRoleRead[]>(`/teams/${teamId}/roles`),

  create: (teamId: string, body: TeamRoleCreate) =>
    api.post<TeamRoleRead>(`/teams/${teamId}/roles`, body),

  update: (teamId: string, roleId: string, body: TeamRoleUpdate) =>
    api.patch<TeamRoleRead>(`/teams/${teamId}/roles/${roleId}`, body),

  archive: (teamId: string, roleId: string) =>
    api.delete(`/teams/${teamId}/roles/${roleId}`),
};
