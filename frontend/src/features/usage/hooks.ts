import { useQuery } from "@tanstack/react-query";

import { usageApi } from "@/features/usage/api";

export function useTeamUsage(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "usage"],
    queryFn: () => usageApi.get(teamId!),
    enabled: Boolean(teamId),
  });
}
