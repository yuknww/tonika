import { useQuery } from "@tanstack/react-query";

import { publicSetlistApi } from "@/features/public/api";

export function usePublicSetlist(token: string | null) {
  return useQuery({
    queryKey: ["public", "setlists", token],
    queryFn: () => publicSetlistApi.get(token!),
    enabled: Boolean(token),
    retry: false,
  });
}
