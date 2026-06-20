import { useQuery } from "@tanstack/react-query";

import { meApi } from "@/features/me/api";

export function useMeHome() {
  return useQuery({
    queryKey: ["me", "home"],
    queryFn: meApi.home,
  });
}
