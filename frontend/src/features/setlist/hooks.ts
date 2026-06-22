import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { setlistApi } from "@/features/setlist/api";
import type {
  MoveDirection,
  SetlistItemCreate,
  SetlistItemUpdate,
  SetlistUpdate,
} from "@/features/setlist/types";

export const setlistKeys = {
  detail: (teamId: string, eventId: string) =>
    ["teams", teamId, "events", eventId, "setlist"] as const,
  eventDetail: (teamId: string, eventId: string) =>
    ["teams", teamId, "events", eventId] as const,
};

export function useSetlistEditor(teamId: string | null, eventId: string | null) {
  return useQuery({
    queryKey: setlistKeys.detail(teamId ?? "", eventId ?? ""),
    queryFn: () => setlistApi.getOrCreate(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
    // Persist-кэш может отдавать устаревший is_published после изменений вне клиента.
    refetchOnMount: "always",
  });
}

function useInvalidateSetlist() {
  const queryClient = useQueryClient();
  return (teamId: string, eventId: string) => {
    void queryClient.invalidateQueries({
      queryKey: setlistKeys.detail(teamId, eventId),
    });
  };
}

function useInvalidateSetlistRelated() {
  const queryClient = useQueryClient();
  return (teamId: string, eventId: string) => {
    void queryClient.invalidateQueries({
      queryKey: setlistKeys.detail(teamId, eventId),
    });
    void queryClient.invalidateQueries({
      queryKey: setlistKeys.eventDetail(teamId, eventId),
    });
  };
}

export function useAddSetlistItem(teamId: string, eventId: string) {
  const invalidate = useInvalidateSetlist();
  return useMutation({
    mutationFn: (payload: SetlistItemCreate) => setlistApi.addItem(teamId, eventId, payload),
    onSuccess: () => invalidate(teamId, eventId),
  });
}

export function useUpdateSetlistItem(teamId: string, eventId: string) {
  const invalidate = useInvalidateSetlist();
  return useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: SetlistItemUpdate }) =>
      setlistApi.updateItem(teamId, eventId, itemId, payload),
    onSuccess: () => invalidate(teamId, eventId),
  });
}

export function useMoveSetlistItem(teamId: string, eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, direction }: { itemId: string; direction: MoveDirection }) =>
      setlistApi.moveItem(teamId, eventId, itemId, direction),
    onSuccess: (data) => {
      queryClient.setQueryData(setlistKeys.detail(teamId, eventId), data);
    },
  });
}

/** Перемещает позицию на целевой индекс через последовательные move up/down. */
export function useMoveSetlistItemToIndex(teamId: string, eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      fromIndex,
      toIndex,
    }: {
      itemId: string;
      fromIndex: number;
      toIndex: number;
    }) => {
      if (fromIndex === toIndex) {
        const cached = queryClient.getQueryData<Awaited<ReturnType<typeof setlistApi.getOrCreate>>>(
          setlistKeys.detail(teamId, eventId),
        );
        if (cached) return cached;
        return setlistApi.getOrCreate(teamId, eventId);
      }

      let current = await setlistApi.moveItem(
        teamId,
        eventId,
        itemId,
        fromIndex < toIndex ? "down" : "up",
      );
      let sorted = [...current.items].sort((a, b) => a.position - b.position);
      let idx = sorted.findIndex((item) => item.id === itemId);

      while (idx !== toIndex && idx >= 0) {
        current = await setlistApi.moveItem(
          teamId,
          eventId,
          itemId,
          idx < toIndex ? "down" : "up",
        );
        sorted = [...current.items].sort((a, b) => a.position - b.position);
        idx = sorted.findIndex((item) => item.id === itemId);
      }

      return current;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(setlistKeys.detail(teamId, eventId), data);
    },
  });
}

export function useUpdateSetlist(teamId: string, eventId: string) {
  const queryClient = useQueryClient();
  const invalidateRelated = useInvalidateSetlistRelated();
  return useMutation({
    mutationFn: (payload: SetlistUpdate) => setlistApi.update(teamId, eventId, payload),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(setlistKeys.detail(teamId, eventId), data);
      if (variables.is_published !== undefined) {
        invalidateRelated(teamId, eventId);
      }
    },
  });
}
