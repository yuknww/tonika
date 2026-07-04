import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { adminApi, type AdminGrantPlanRequest } from "@/features/admin/api";

export function useAdminAccounts(search: string) {
  return useQuery({
    queryKey: ["admin", "accounts", search],
    queryFn: () => adminApi.listAccounts(search || undefined),
  });
}

export function useGrantPlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      ownerUserId,
      body,
    }: {
      ownerUserId: string;
      body: AdminGrantPlanRequest;
    }) => adminApi.grantPlan(ownerUserId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "accounts"] });
    },
  });
}
