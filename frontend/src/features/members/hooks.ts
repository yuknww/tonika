import { useQuery } from "@tanstack/react-query";

import { membersApi } from "@/features/members/api";

export function useMembers(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "members"],
    queryFn: () => membersApi.list(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useMember(teamId: string | null, membershipId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "members", membershipId],
    queryFn: () => membersApi.get(teamId!, membershipId!),
    enabled: Boolean(teamId && membershipId),
  });
}
