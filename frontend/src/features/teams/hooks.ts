import { useMutation, useQueryClient } from "@tanstack/react-query";

import { teamsApi } from "@/features/teams/api";
import type { TeamUpdate } from "@/features/teams/types";

/** Переименование команды (owner). Инвалидирует список команд и главную. */
export function useUpdateTeam(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: TeamUpdate) => teamsApi.update(teamId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}
