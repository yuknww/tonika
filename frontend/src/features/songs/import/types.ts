/** Типы импорта песен. */

export type ImportConfidence = "high" | "medium" | "low";
export type ImportSource = "url" | "text";

export interface SongImportPreviewRequest {
  source: ImportSource;
  url?: string;
  raw_text?: string;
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
