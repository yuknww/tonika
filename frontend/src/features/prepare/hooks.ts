import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { prepareApi } from "@/features/prepare/api";
import type { PrepStatusUpdate, PrepViewPreset, SectionNoteUpsert } from "@/features/prepare/types";

export const prepareKeys = {
  event: (teamId: string, eventId: string) =>
    ["teams", teamId, "events", eventId, "prepare"] as const,
  song: (teamId: string, eventId: string, songId: string) =>
    ["teams", teamId, "events", eventId, "prepare", "songs", songId] as const,
  prepContext: (teamId: string, songId: string) =>
    ["teams", teamId, "songs", songId, "prep-context"] as const,
  sectionNotes: (teamId: string, songId: string) =>
    ["teams", teamId, "songs", songId, "section-notes"] as const,
  songPrefs: (teamId: string, songId: string) =>
    ["teams", teamId, "songs", songId, "prefs"] as const,
};

function invalidateTeamLiveQueries(queryClient: QueryClient, teamId: string) {
  void queryClient.invalidateQueries({
    predicate: (query) =>
      query.queryKey[0] === "teams" &&
      query.queryKey[1] === teamId &&
      query.queryKey[2] === "events" &&
      query.queryKey[4] === "live",
  });
}

export function useEventPrepare(teamId: string | null, eventId: string | null) {
  return useQuery({
    queryKey: prepareKeys.event(teamId ?? "", eventId ?? ""),
    queryFn: () => prepareApi.getEventPrepare(teamId!, eventId!),
    enabled: Boolean(teamId && eventId),
  });
}

export function usePrepareSong(
  teamId: string | null,
  eventId: string | null,
  songId: string | null,
) {
  return useQuery({
    queryKey: prepareKeys.song(teamId ?? "", eventId ?? "", songId ?? ""),
    queryFn: () => prepareApi.getPrepareSong(teamId!, eventId!, songId!),
    enabled: Boolean(teamId && eventId && songId),
  });
}

export function useSongPrepContext(teamId: string | null, songId: string | null) {
  return useQuery({
    queryKey: prepareKeys.prepContext(teamId ?? "", songId ?? ""),
    queryFn: () => prepareApi.getSongPrepContext(teamId!, songId!),
    enabled: Boolean(teamId && songId),
  });
}

export function useSectionNotes(teamId: string | null, songId: string | null) {
  return useQuery({
    queryKey: prepareKeys.sectionNotes(teamId ?? "", songId ?? ""),
    queryFn: () => prepareApi.listSectionNotes(teamId!, songId!),
    enabled: Boolean(teamId && songId),
  });
}

export function useSongViewPreset(teamId: string, songId: string, liveEventId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (preset: PrepViewPreset) =>
      prepareApi.updatePrefs(teamId, songId, { prep_view_preset: preset }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: prepareKeys.prepContext(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: prepareKeys.songPrefs(teamId, songId) });
      invalidateTeamLiveQueries(queryClient, teamId);
      if (liveEventId) {
        void queryClient.invalidateQueries({
          queryKey: ["teams", teamId, "events", liveEventId, "live"],
        });
      }
    },
  });
}

export function useSetPrepareSongStatus(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      eventId,
      songId,
      data,
    }: {
      eventId: string;
      songId: string;
      data: PrepStatusUpdate;
    }) => prepareApi.setSongStatus(teamId, eventId, songId, data),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: prepareKeys.event(teamId, variables.eventId),
      });
      void queryClient.invalidateQueries({
        queryKey: prepareKeys.song(teamId, variables.eventId, variables.songId),
      });
      void queryClient.invalidateQueries({
        queryKey: prepareKeys.prepContext(teamId, variables.songId),
      });
    },
  });
}

/** @deprecated Используйте useSongViewPreset */
export function useUpdateSongPrefs(teamId: string, songId: string, eventId?: string) {
  const mutation = useSongViewPreset(teamId, songId);
  const queryClient = useQueryClient();
  return {
    ...mutation,
    mutate: (preset: PrepViewPreset, options?: Parameters<typeof mutation.mutate>[1]) => {
      mutation.mutate(preset, {
        ...options,
        onSuccess: (...args) => {
          if (eventId) {
            void queryClient.invalidateQueries({
              queryKey: prepareKeys.song(teamId, eventId, songId),
            });
          }
          options?.onSuccess?.(...args);
        },
      });
    },
  };
}

export function useUpsertSectionNote(teamId: string, songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sectionIndex,
      data,
    }: {
      sectionIndex: number;
      data: SectionNoteUpsert;
    }) => prepareApi.upsertSectionNote(teamId, songId, sectionIndex, data),
    onMutate: async ({ sectionIndex, data }) => {
      await queryClient.cancelQueries({ queryKey: prepareKeys.prepContext(teamId, songId) });
      const previous = queryClient.getQueryData(prepareKeys.prepContext(teamId, songId));
      queryClient.setQueryData(prepareKeys.prepContext(teamId, songId), (old: unknown) => {
        if (!old || typeof old !== "object") return old;
        const ctx = old as {
          section_notes: Array<{ section_index: number; section_title: string; note: string }>;
        };
        const trimmed = data.note.trim();
        const nextNotes = trimmed
          ? [
              ...ctx.section_notes.filter((n) => n.section_index !== sectionIndex),
              {
                section_index: sectionIndex,
                section_title: data.section_title,
                note: trimmed,
                updated_at: new Date().toISOString(),
              },
            ]
          : ctx.section_notes.filter((n) => n.section_index !== sectionIndex);
        return { ...ctx, section_notes: nextNotes };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(prepareKeys.prepContext(teamId, songId), context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: prepareKeys.prepContext(teamId, songId) });
      void queryClient.invalidateQueries({ queryKey: prepareKeys.sectionNotes(teamId, songId) });
      invalidateTeamLiveQueries(queryClient, teamId);
    },
  });
}
