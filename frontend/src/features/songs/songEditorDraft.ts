import type { DraftSource } from "@/features/songs/SongEditorSections";
import type { SongDetailRead } from "@/features/songs/types";

export interface SongEditorSnapshot {
  title: string;
  artist: string;
  defaultKey: string;
  originalKey: string;
  bpm: string;
  meter: string;
  tags: string;
  content: string;
  versionKey: string;
  sources: DraftSource[];
}

export interface SongDraftIdentity {
  userId: string;
  teamId: string;
  songId: string;
}

interface StoredSongDraft {
  version: 1;
  identity: SongDraftIdentity;
  baseline: SongEditorSnapshot;
  values: SongEditorSnapshot;
}

export type SongDraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const TEXT_FIELDS = [
  "title", "artist", "defaultKey", "originalKey", "bpm", "meter", "tags", "content", "versionKey",
] as const;
const SOURCE_FIELDS = ["type", "url", "title", "artist", "originalKey"] as const;
// Резерв живёт только до перезагрузки приложения, но переживает переходы между страницами.
const memoryFallbackDrafts = new Map<string, string>();
// Если очистка localStorage не удалась, устаревший диск не восстанавливаем в этой SPA-сессии.
const clearedDrafts = new Set<string>();

/** Пустая форма, в том числе для песни без ChordPro-версий. */
export function emptySongEditorSnapshot(): SongEditorSnapshot {
  return {
    title: "", artist: "", defaultKey: "", originalKey: "", bpm: "", meter: "",
    tags: "", content: "", versionKey: "", sources: [],
  };
}

/** Фиксирует исходные поля сервера, чтобы refetch не менял форму и сравнение при сохранении. */
export function songEditorSnapshot(song: SongDetailRead): SongEditorSnapshot {
  const version = song.versions.find((item) => item.is_primary) ?? song.versions[0];
  return {
    title: song.title,
    artist: song.artist ?? "",
    defaultKey: song.default_key ?? "",
    originalKey: song.original_key ?? "",
    bpm: song.bpm != null ? String(song.bpm) : "",
    meter: song.meter ?? "",
    tags: song.tags.join(", "),
    content: version?.content ?? "",
    versionKey: version?.key ?? song.default_key ?? "",
    sources: song.sources.map((source) => ({
      id: source.id, type: source.type, url: source.url ?? "", title: source.title ?? "",
      artist: source.artist ?? "", originalKey: source.original_key ?? "",
    })),
  };
}

/** Пользователь, команда и песня имеют независимые черновики. */
export function songDraftStorageKey(identity: SongDraftIdentity): string {
  return `tonika:song-draft:v1:${[identity.userId, identity.teamId, identity.songId].map(encodeURIComponent).join(":")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSnapshot(value: unknown): SongEditorSnapshot | null {
  if (!isRecord(value) || !TEXT_FIELDS.every((field) => typeof value[field] === "string")) return null;
  if (!Array.isArray(value.sources)) return null;
  const sources: DraftSource[] = [];
  for (const source of value.sources) {
    if (!isRecord(source) || !SOURCE_FIELDS.every((field) => typeof source[field] === "string")) return null;
    if (source.id !== undefined && typeof source.id !== "string") return null;
    sources.push({
      ...(typeof source.id === "string" ? { id: source.id } : {}),
      type: source.type as string, url: source.url as string, title: source.title as string,
      artist: source.artist as string, originalKey: source.originalKey as string,
    });
  }
  const snapshot = emptySongEditorSnapshot();
  for (const field of TEXT_FIELDS) snapshot[field] = value[field] as string;
  return { ...snapshot, sources };
}

/** Повреждённое или чужое содержимое localStorage никогда не попадает в редактор. */
export function parseSongDraft(raw: string | null, identity: SongDraftIdentity): StoredSongDraft | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1 || !isRecord(value.identity)) return null;
    const storedIdentity = value.identity;
    if (!Object.entries(identity).every(([field, expected]) => storedIdentity[field] === expected)) return null;
    const baseline = parseSnapshot(value.baseline);
    const values = parseSnapshot(value.values);
    return baseline && values ? { version: 1, identity, baseline, values } : null;
  } catch {
    return null;
  }
}

/** Сравнивает только известные поля, сохраняя порядок строк и источников. */
export function sameSongEditorSnapshot(left: SongEditorSnapshot, right: SongEditorSnapshot): boolean {
  return TEXT_FIELDS.every((field) => left[field] === right[field])
    && left.sources.length === right.sources.length
    && left.sources.every((source, index) => {
      const other = right.sources[index];
      return other && source.id === other.id && SOURCE_FIELDS.every((field) => source[field] === other[field]);
    });
}

/** Синхронная запись каждого изменения; завершённая сессия не воскрешает очищенный черновик. */
export class SongEditorDraftSession {
  readonly baseline: SongEditorSnapshot;
  readonly restored: boolean;
  values: SongEditorSnapshot;
  storageAvailable: boolean;
  private readonly draftBaseline: SongEditorSnapshot;
  private completed = false;
  private edited = false;

  constructor(
    private readonly identity: SongDraftIdentity,
    baseline: SongEditorSnapshot,
    private readonly storage: SongDraftStorage | null,
  ) {
    this.baseline = baseline;
    this.storageAvailable = Boolean(storage);
    const key = songDraftStorageKey(identity);
    const memoryDraft = memoryFallbackDrafts.get(key);
    let draft: StoredSongDraft | null = null;
    if (memoryDraft || clearedDrafts.has(key)) {
      draft = parseSongDraft(memoryDraft ?? null, identity);
      this.storageAvailable = false;
    } else {
      try {
        draft = parseSongDraft(storage?.getItem(key) ?? null, identity);
      } catch {
        this.storageAvailable = false;
      }
    }
    this.restored = Boolean(draft);
    this.values = draft?.values ?? baseline;
    this.draftBaseline = draft?.baseline ?? baseline;
  }

  get dirty(): boolean {
    return !this.completed && !sameSongEditorSnapshot(this.values, this.baseline);
  }

  /** Refetch только сообщает о чужой правке; локальное содержимое остаётся целым. */
  serverChanged(current: SongEditorSnapshot): boolean {
    return !this.completed && !sameSongEditorSnapshot(this.draftBaseline, current);
  }

  /** Сохраняет новое значение до следующего рендера и до возможного ухода со страницы. */
  update(values: SongEditorSnapshot): void {
    this.edited = true;
    this.values = values;
    this.flush();
  }

  /** Повторяет запись при уходе в фон; ошибки хранилища остаются видимыми пользователю. */
  flush(): void {
    if (this.completed || (!this.edited && !this.restored)) return;
    const key = songDraftStorageKey(this.identity);
    const draft = this.dirty ? JSON.stringify({
      version: 1, identity: this.identity, baseline: this.draftBaseline, values: this.values,
    } satisfies StoredSongDraft) : null;
    if (draft) {
      memoryFallbackDrafts.set(key, draft);
      clearedDrafts.delete(key);
    } else {
      memoryFallbackDrafts.delete(key);
      clearedDrafts.add(key);
    }
    try {
      if (!this.storage) throw new Error("Локальное хранилище недоступно");
      if (draft) this.storage.setItem(key, draft);
      else this.storage.removeItem(key);
      memoryFallbackDrafts.delete(key);
      clearedDrafts.delete(key);
      this.storageAvailable = true;
    } catch {
      this.storageAvailable = false;
    }
  }

  /** Вызывается только после успеха всех операций сохранения или удаления на сервере. */
  complete(): void {
    this.completed = true;
    const key = songDraftStorageKey(this.identity);
    memoryFallbackDrafts.delete(key);
    clearedDrafts.add(key);
    try {
      if (this.storage) {
        this.storage.removeItem(key);
        clearedDrafts.delete(key);
      }
    } catch {
      this.storageAvailable = false;
    }
  }
}
