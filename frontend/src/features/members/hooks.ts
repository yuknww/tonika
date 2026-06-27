import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { membersApi } from "@/features/members/api";
import type { MemberRolesUpdate } from "@/features/members/types";
import type { MemberRead } from "@/features/events/types";
import { useAuth } from "@/features/auth/AuthProvider";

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

export function useMyMembership(teamId: string | null) {
  const { user } = useAuth();
  const membersQuery = useMembers(teamId);

  const myMember =
    membersQuery.data?.find((m) => m.user_id === user?.id) ?? null;

  return {
    ...membersQuery,
    myMember,
    membershipId: myMember?.membership_id ?? null,
  };
}

export function useUpdateMemberRoles(teamId: string, membershipId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: MemberRolesUpdate) =>
      membersApi.updateRoles(teamId, membershipId, body),
    onSuccess: (member) => {
      queryClient.setQueryData<MemberRead[]>(["teams", teamId, "members"], (old) =>
        old?.map((item) => (item.membership_id === membershipId ? member : item)),
      );
      queryClient.setQueryData(["teams", teamId, "members", membershipId], member);
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
    },
  });
}

export function useRemoveMember(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (membershipId: string) => membersApi.delete(teamId, membershipId),
    onSuccess: (_data, membershipId) => {
      queryClient.setQueryData<MemberRead[]>(["teams", teamId, "members"], (old) =>
        old?.filter((item) => item.membership_id !== membershipId),
      );
      queryClient.removeQueries({ queryKey: ["teams", teamId, "members", membershipId] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "usage"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "home"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "leader-home"] });
    },
  });
}

export function useUpdateMemberAccess(teamId: string, membershipId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (accessLevel: string) =>
      membersApi.updateAccess(teamId, membershipId, accessLevel),
    onSuccess: (member) => {
      queryClient.setQueryData<MemberRead[]>(["teams", teamId, "members"], (old) =>
        old?.map((item) => (item.membership_id === membershipId ? member : item)),
      );
      queryClient.setQueryData(["teams", teamId, "members", membershipId], member);
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "usage"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
  });
}

export function useTransferOwnership(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (membershipId: string) =>
      membersApi.transferOwnership(teamId, membershipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "members"] });
      void queryClient.invalidateQueries({ queryKey: ["teams", teamId, "usage"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
  });
}
