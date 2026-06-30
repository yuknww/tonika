import { uploadFileToS3 } from "@/features/files/api";
import type {
  SongImportConfirmRequest,
  SongImportPreviewRead,
  SongImportPreviewRequest,
  SongImportUploadUrlCreate,
  SongImportUploadUrlRead,
} from "@/features/songs/import/types";
import type { SongRead } from "@/features/songs/types";
import { api } from "@/lib/api";

export const MAX_IMPORT_BYTES = 15 * 1024 * 1024;

export const songImportApi = {
  requestUploadUrl: (teamId: string, data: SongImportUploadUrlCreate) =>
    api.post<SongImportUploadUrlRead>(`/teams/${teamId}/songs/import/upload-url`, data),

  preview: (teamId: string, data: SongImportPreviewRequest) =>
    api.post<SongImportPreviewRead>(`/teams/${teamId}/songs/import/preview`, data),

  confirm: (teamId: string, data: SongImportConfirmRequest) =>
    api.post<SongRead>(`/teams/${teamId}/songs/import`, data),
};

/** Загружает файл во временный S3 для импорта и возвращает s3_key. */
export async function uploadImportFile(teamId: string, file: File): Promise<string> {
  const contentType = file.type || "application/octet-stream";
  const uploadMeta = await songImportApi.requestUploadUrl(teamId, {
    original_name: file.name,
    content_type: contentType,
    size_bytes: file.size,
  });
  await uploadFileToS3(
    uploadMeta.upload_url,
    file,
    uploadMeta.content_type ?? contentType,
  );
  return uploadMeta.s3_key;
}
