import type {
  SongImportConfirmRequest,
  SongImportPreviewRead,
  SongImportPreviewRequest,
} from "@/features/songs/import/types";
import type { SongRead } from "@/features/songs/types";
import { api } from "@/lib/api";

export const songImportApi = {
  preview: (teamId: string, data: SongImportPreviewRequest) =>
    api.post<SongImportPreviewRead>(`/teams/${teamId}/songs/import/preview`, data),

  confirm: (teamId: string, data: SongImportConfirmRequest) =>
    api.post<SongRead>(`/teams/${teamId}/songs/import`, data),
};
