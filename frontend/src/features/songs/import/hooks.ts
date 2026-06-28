import { useMutation, useQueryClient } from "@tanstack/react-query";

import { songImportApi } from "@/features/songs/import/api";
import type {
  SongImportConfirmRequest,
  SongImportPreviewRequest,
} from "@/features/songs/import/types";
import { invalidateSongCaches } from "@/features/songs/hooks";

export function useImportPreview(teamId: string) {
  return useMutation({
    mutationFn: (data: SongImportPreviewRequest) => songImportApi.preview(teamId, data),
  });
}

export function useImportConfirm(teamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SongImportConfirmRequest) => songImportApi.confirm(teamId, data),
    onSuccess: (song) => {
      invalidateSongCaches(queryClient, teamId, song.id);
    },
  });
}
