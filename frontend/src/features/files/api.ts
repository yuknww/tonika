import { api } from "@/lib/api";

export interface FileRegister {
  s3_key: string;
  original_name: string;
  content_type: string;
  size_bytes: number;
}

export interface FileUploadUrlCreate {
  original_name: string;
  content_type: string;
  size_bytes: number;
}

export interface FileUploadUrlRead {
  upload_url: string;
  s3_key: string;
  expires_in: number;
}

export interface FileRead {
  id: string;
  team_id: string;
  s3_key: string;
  original_name: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
}

export interface FileDownloadRead {
  download_url: string;
  original_name: string;
  content_type: string;
  expires_in: number;
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const filesApi = {
  requestUploadUrl: (teamId: string, data: FileUploadUrlCreate) =>
    api.post<FileUploadUrlRead>(`/teams/${teamId}/files/upload-url`, data),

  register: (teamId: string, data: FileRegister) =>
    api.post<FileRead>(`/teams/${teamId}/files`, data),

  getDownloadUrl: (fileId: string) => api.get<FileDownloadRead>(`/files/${fileId}`),
};

/** Загружает файл напрямую в S3 по presigned URL. */
export async function uploadFileToS3(
  uploadUrl: string,
  file: File,
  contentType: string,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": contentType },
    });
  } catch {
    throw new Error(
      "Не удалось отправить файл в хранилище. Проверьте доступность S3 и обновите страницу.",
    );
  }
  if (!response.ok) {
    throw new Error("Не удалось загрузить файл в хранилище");
  }
}

/** Полный цикл: presigned URL → S3 → регистрация метаданных. */
export async function uploadTeamFile(teamId: string, file: File): Promise<FileRead> {
  const uploadMeta = await filesApi.requestUploadUrl(teamId, {
    original_name: file.name,
    content_type: file.type || "application/octet-stream",
    size_bytes: file.size,
  });
  const contentType = file.type || "application/octet-stream";
  await uploadFileToS3(uploadMeta.upload_url, file, contentType);
  return filesApi.register(teamId, {
    s3_key: uploadMeta.s3_key,
    original_name: file.name,
    content_type: file.type || "application/octet-stream",
    size_bytes: file.size,
  });
}

export function fileMaterialKind(file: File): "pdf" | "audio" {
  if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg)$/i.test(file.name)) {
    return "audio";
  }
  return "pdf";
}

export function linkMaterialKind(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
    return "youtube";
  }
  return "cloud_link";
}
