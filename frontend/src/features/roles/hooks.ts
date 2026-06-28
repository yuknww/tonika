import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  rolesApi,
  type TeamRoleCreate,
  type TeamRoleRead,
  type TeamRoleUpdate,
} from "@/features/roles/api";

export const roleKeys = {
  all: (teamId: string) => ["teams", teamId, "roles"] as const,
};

export function useTeamRoles(teamId: string | null) {
  return useQuery({
    queryKey: roleKeys.all(teamId ?? ""),
    queryFn: () => rolesApi.list(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useCreateRole(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: TeamRoleCreate) => rolesApi.create(teamId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roleKeys.all(teamId) });
    },
  });
}

export function useUpdateRole(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ roleId, body }: { roleId: string; body: TeamRoleUpdate }) =>
      rolesApi.update(teamId, roleId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roleKeys.all(teamId) });
    },
  });
}

export function useArchiveRole(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (roleId: string) => rolesApi.archive(teamId, roleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roleKeys.all(teamId) });
    },
  });
}

export type { TeamRoleRead };
