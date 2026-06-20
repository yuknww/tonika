import { useMemo, useState } from "react";

import { ChordProSheet } from "@/features/chords/components";
import { renderChordPro } from "@/features/chords/transform";

interface SongEditorChordSectionProps {
  content: string;
  versionKey: string;
  onContentChange: (value: string) => void;
  onKeyChange: (value: string) => void;
  error?: string | null;
}

/** ChordPro-редактор с живым превью. */
export function SongEditorChordSection({
  content,
  versionKey,
  onContentChange,
  onKeyChange,
  error,
}: SongEditorChordSectionProps) {
  const preview = useMemo(() => {
    if (!content.trim()) return null;
    return renderChordPro(content, {
      fallbackKey: versionKey || "C",
      targetKey: versionKey || "C",
      displayMode: "letters",
    });
  }, [content, versionKey]);

  return (
    <section className="animate-riseIn space-y-4 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <h2 className="font-display text-xl text-ink">Текст и аккорды (ChordPro)</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block">
          <span className="text-[13px] font-semibold text-ink">ChordPro-текст</span>
          <textarea
            required
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            rows={16}
            spellCheck={false}
            className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-3 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            placeholder="{key: G}&#10;# Куплет&#10;[G]Строка с [D]аккордами"
          />
        </label>
        <div>
          <p className="text-[13px] font-semibold text-ink">Превью</p>
          <div className="mt-1.5 min-h-[12rem] rounded-2xl border border-line bg-paper p-4">
            {preview ? (
              <ChordProSheet blocks={preview.blocks} variant="day" />
            ) : (
              <p className="text-[13px] text-muted">Превью появится после ввода ChordPro</p>
            )}
          </div>
        </div>
      </div>
      <label className="block max-w-xs">
        <span className="text-[13px] font-semibold text-ink">Тональность версии</span>
        <input
          value={versionKey}
          onChange={(e) => onKeyChange(e.target.value)}
          placeholder="G"
          className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
      )}
    </section>
  );
}

interface SongEditorFieldsProps {
  title: string;
  artist: string;
  defaultKey: string;
  originalKey: string;
  bpm: string;
  meter: string;
  tags: string;
  onTitleChange: (v: string) => void;
  onArtistChange: (v: string) => void;
  onDefaultKeyChange: (v: string) => void;
  onOriginalKeyChange: (v: string) => void;
  onBpmChange: (v: string) => void;
  onMeterChange: (v: string) => void;
  onTagsChange: (v: string) => void;
}

/** Основные поля песни в редакторе. */
export function SongEditorFields(props: SongEditorFieldsProps) {
  return (
    <section className="animate-riseIn space-y-4 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <h2 className="font-display text-xl text-ink">О песне</h2>
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Название</span>
        <input
          required
          value={props.title}
          onChange={(e) => props.onTitleChange(e.target.value)}
          className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 text-[16px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Исполнитель</span>
        <input
          value={props.artist}
          onChange={(e) => props.onArtistChange(e.target.value)}
          className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 text-[16px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[13px] font-semibold text-ink">Тональность команды</span>
          <input
            value={props.defaultKey}
            onChange={(e) => props.onDefaultKeyChange(e.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold text-ink">Оригинальная тональность</span>
          <input
            value={props.originalKey}
            onChange={(e) => props.onOriginalKeyChange(e.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[13px] font-semibold text-ink">BPM</span>
          <input
            inputMode="numeric"
            value={props.bpm}
            onChange={(e) => props.onBpmChange(e.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold text-ink">Размер</span>
          <input
            value={props.meter}
            onChange={(e) => props.onMeterChange(e.target.value)}
            placeholder="4/4"
            className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 font-mono text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Теги (через запятую)</span>
        <input
          value={props.tags}
          onChange={(e) => props.onTagsChange(e.target.value)}
          placeholder="хвала, быстрая"
          className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
    </section>
  );
}

export interface DraftSource {
  url: string;
  title: string;
  artist: string;
  originalKey: string;
}

interface SongEditorSourcesSectionProps {
  existingSources: { id: string; url: string | null; title: string | null; artist: string | null }[];
  draftSources: DraftSource[];
  onAddDraft: () => void;
  onDraftChange: (index: number, field: keyof DraftSource, value: string) => void;
  onRemoveDraft: (index: number) => void;
}

/** Источники песни: существующие (только чтение) + новые черновики. */
export function SongEditorSourcesSection({
  existingSources,
  draftSources,
  onAddDraft,
  onDraftChange,
  onRemoveDraft,
}: SongEditorSourcesSectionProps) {
  return (
    <section className="animate-riseIn space-y-4 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl text-ink">Источники</h2>
        <button
          type="button"
          onClick={onAddDraft}
          className="text-[13px] font-semibold text-ember transition hover:text-emberStrong"
        >
          + Добавить
        </button>
      </div>
      {existingSources.length > 0 && (
        <ul className="space-y-2">
          {existingSources.map((source) => (
            <li
              key={source.id}
              className="rounded-2xl border border-line bg-paper px-3 py-2.5 text-[13px] text-muted"
            >
              {source.title ?? "Источник"}
              {source.url && (
                <>
                  {" · "}
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-ember">
                    ссылка
                  </a>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {draftSources.map((source, index) => (
        <div key={index} className="space-y-2 rounded-2xl border border-lineSoft bg-paper p-3">
          <label className="block">
            <span className="text-[12px] font-semibold text-ink">Ссылка</span>
            <input
              required
              value={source.url}
              onChange={(e) => onDraftChange(index, "url", e.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-[14px] text-ink outline-none focus:border-ember"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-semibold text-ink">Название</span>
            <input
              value={source.title}
              onChange={(e) => onDraftChange(index, "title", e.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-[14px] text-ink outline-none focus:border-ember"
            />
          </label>
          <button
            type="button"
            onClick={() => onRemoveDraft(index)}
            className="text-[12px] font-semibold text-claret"
          >
            Удалить
          </button>
        </div>
      ))}
    </section>
  );
}

export function useSongEditorFormState(initial?: {
  title?: string;
  artist?: string | null;
  default_key?: string | null;
  original_key?: string | null;
  bpm?: number | null;
  meter?: string | null;
  tags?: string[];
  content?: string;
  versionKey?: string | null;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [artist, setArtist] = useState(initial?.artist ?? "");
  const [defaultKey, setDefaultKey] = useState(initial?.default_key ?? "");
  const [originalKey, setOriginalKey] = useState(initial?.original_key ?? "");
  const [bpm, setBpm] = useState(initial?.bpm != null ? String(initial.bpm) : "");
  const [meter, setMeter] = useState(initial?.meter ?? "");
  const [tags, setTags] = useState(initial?.tags?.join(", ") ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [versionKey, setVersionKey] = useState(initial?.versionKey ?? initial?.default_key ?? "");
  const [draftSources, setDraftSources] = useState<DraftSource[]>([]);
  const [chordError, setChordError] = useState<string | null>(null);

  return {
    title,
    artist,
    defaultKey,
    originalKey,
    bpm,
    meter,
    tags,
    content,
    versionKey,
    draftSources,
    chordError,
    setTitle,
    setArtist,
    setDefaultKey,
    setOriginalKey,
    setBpm,
    setMeter,
    setTags,
    setContent,
    setVersionKey,
    setDraftSources,
    setChordError,
  };
}

export function parseTagsInput(raw: string): string[] {
  return raw
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number.parseInt(trimmed, 10);
  return Number.isFinite(value) ? value : null;
}
