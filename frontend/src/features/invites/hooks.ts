import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { invitesApi } from "@/features/invites/api";
import type { InviteCreate } from "@/features/invites/types";

export function useInvites(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "invites"],
    queryFn: () => invitesApi.list(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useCreateInvite(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: InviteCreate) => invitesApi.create(teamId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "invites"] });
    },
  });
}

export function useRevokeInvite(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (inviteId: string) => invitesApi.revoke(teamId, inviteId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "invites"] });
    },
  });
}

/** Полная ссылка для принятия приглашения. */
export function inviteJoinUrl(token: string): string {
  if (typeof window === "undefined") {
    return `/join/${token}`;
  }
  return `${window.location.origin}/join/${token}`;
}
