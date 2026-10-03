import type { SongImportPreviewRead } from "@/features/songs/import/types";

/** Сохраняем результат разбора и ручную правку, исходный файл в браузере не храним. */
export interface ImportDraft {
  preview: SongImportPreviewRead;
  title: string;
  artist: string;
  defaultKey: string;
  originalKey: string;
  bpm: string;
  meter: string;
  tags: string;
  content: string;
  versionKey: string;
}

const FIELDS = ["title", "artist", "defaultKey", "originalKey", "bpm", "meter", "tags", "content", "versionKey"] as const;

/** Старый или повреждённый черновик не должен ломать открытие мастера. */
export function parseImportDraft(raw: string | null): ImportDraft | null {
  if (!raw) return null;
  try {
    const envelope: unknown = JSON.parse(raw);
    if (!envelope || typeof envelope !== "object" || !("version" in envelope) || envelope.version !== 1 || !("draft" in envelope)) return null;
    const draft = envelope.draft;
    if (!draft || typeof draft !== "object") return null;
    const record = draft as Record<string, unknown>;
    if (!FIELDS.every((field) => typeof record[field] === "string")) return null;
    const preview = record.preview;
    if (!preview || typeof preview !== "object") return null;
    const p = preview as Record<string, unknown>;
    if (typeof p.title !== "string" || typeof p.chordpro_content !== "string" || !Array.isArray(p.warnings) || !p.warnings.every((warning) => typeof warning === "string")) return null;
    if (!["low", "medium", "high"].includes(String(p.confidence))) return null;
    if (!["provider", "artist", "original_key", "default_key", "meter", "source_url"].every((field) => p[field] === null || typeof p[field] === "string")) return null;
    if (p.bpm !== null && (typeof p.bpm !== "number" || !Number.isFinite(p.bpm))) return null;
    return draft as ImportDraft;
  } catch {
    return null;
  }
}

export function readImportDraft(key: string): ImportDraft | null {
  try {
    return parseImportDraft(localStorage.getItem(key));
  } catch {
    return null;
  }
}
