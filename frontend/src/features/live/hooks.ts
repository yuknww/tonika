import { useQuery } from "@tanstack/react-query";

import { liveApi } from "@/features/live/api";

export function useLiveData(teamId: string | null, eventId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "events", eventId, "live"],
    queryFn: () => liveApi.get(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
    staleTime: 1000 * 60 * 60,
  });
}
