import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { leaderApi } from "@/features/leader/api";
import { api } from "@/lib/api";
import type { TeamRoleRead } from "@/features/events/types";

export function useLeaderHome(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "leader-home"],
    queryFn: () => leaderApi.leaderHome(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useCoverage(teamId: string | null, eventId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "events", eventId, "coverage"],
    queryFn: () => leaderApi.coverage(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
  });
}

export function useSubstitutes(
  teamId: string | null,
  eventId: string | null,
  teamRoleId?: string | null,
) {
  return useQuery({
    queryKey: ["teams", teamId, "events", eventId, "substitutes", teamRoleId ?? "all"],
    queryFn: () => leaderApi.substitutes(teamId!, eventId!, teamRoleId ?? undefined),
    enabled: Boolean(teamId && eventId),
  });
}

export function useTeamRoles(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "roles"],
    queryFn: () => api.get<TeamRoleRead[]>(`/teams/${teamId}/roles`),
    enabled: Boolean(teamId),
  });
}

export function useRemindUnconfirmed() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ teamId, eventId }: { teamId: string; eventId: string }) =>
      leaderApi.remindUnconfirmed(teamId, eventId),
    onSettled: (_data, _err, vars) => {
      void queryClient.invalidateQueries({
        queryKey: ["teams", vars.teamId, "events", vars.eventId, "coverage"],
      });
    },
  });
}

/** Инвалидация кэша лидера после мутаций назначений. */
export function invalidateLeaderQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  teamId: string,
  eventId: string,
) {
  void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "leader-home"] });
  void queryClient.invalidateQueries({
    queryKey: ["teams", teamId, "events", eventId, "coverage"],
  });
  void queryClient.invalidateQueries({
    queryKey: ["teams", teamId, "events", eventId, "substitutes"],
  });
  void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "events", eventId] });
}
