/** Типы импорта песен. */

import type { ImportAiModelTier } from "@/features/songs/import/aiModels";

export type ImportConfidence = "high" | "medium" | "low";
export type ImportSource = "url" | "text" | "file";

export type { ImportAiModelTier };

export interface SongImportUploadUrlCreate {
  original_name: string;
  content_type: string;
  size_bytes: number;
}

export interface SongImportUploadUrlRead {
  upload_url: string;
  s3_key: string;
  /** MIME для PUT — должен совпадать с подписью presigned URL. */
  content_type: string;
  expires_in: number;
}

export interface SongImportPreviewRequest {
  source: ImportSource;
  url?: string;
  raw_text?: string;
  s3_key?: string;
  ai_model?: ImportAiModelTier;
}

export interface SongImportPreviewRead {
  provider: string | null;
  title: string;
  artist: string | null;
  original_key: string | null;
  default_key: string | null;
  bpm: number | null;
  meter: string | null;
  chordpro_content: string;
  source_url: string | null;
  warnings: string[];
  confidence: ImportConfidence;
}

export interface SongImportConfirmRequest {
  provider?: string | null;
  title: string;
  artist?: string | null;
  original_key?: string | null;
  default_key?: string | null;
  bpm?: number | null;
  meter?: string | null;
  chordpro_content: string;
  source_url?: string | null;
  tags?: string[];
  language?: string | null;
}

export type ImportSourceMode = "url" | "text" | "file" | "photo";
