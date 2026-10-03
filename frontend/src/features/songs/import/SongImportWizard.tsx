import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  SongEditorFields,
  parseOptionalInt,
  parseTagsInput,
} from "@/features/songs/SongEditorSections";
import { SongEditorChordSection } from "@/features/songs/SongEditorChordSection";
import { validateChordProContent } from "@/features/songs/chordProValidation";
import { MAX_IMPORT_BYTES, uploadImportFile } from "@/features/songs/import/api";
import type { ImportSourceMode, SongImportPreviewRead } from "@/features/songs/import/types";
import { useImportConfirm, useImportPreview } from "@/features/songs/import/hooks";
import { useTeamUsage } from "@/features/usage/hooks";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { readImportDraft, type ImportDraft } from "@/features/songs/import/importDraft";
import { PhotoImportPreview } from "@/features/songs/import/PhotoImportPreview";

type ImportStep = "source" | "preview";

interface SongImportWizardProps {
  teamId: string;
  open: boolean;
  onClose: () => void;
}

const EXAMPLE_URLS = [
  "https://holychords.pro/25139",
  "https://kg-music.club/songs/sad-iz-razvalin-5",
  "https://fonki.pro/minus/7718",
];

const FILE_ACCEPT =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

/** Мастер импорта: ссылка, текст, PDF/Word, фото. */
export function SongImportWizard({ teamId, open, onClose }: SongImportWizardProps) {
  const { user } = useAuth();
  const storageKey = `tonika:import-draft:v1:${user?.id ?? ""}:${teamId}`;
  return <SongImportWizardContent key={storageKey} teamId={teamId} open={open} onClose={onClose} storageKey={storageKey} />;
}

function SongImportWizardContent({ teamId, open, onClose, storageKey }: SongImportWizardProps & { storageKey: string }) {
  const navigate = useNavigate();
  const previewMutation = useImportPreview(teamId);
  const confirmMutation = useImportConfirm(teamId);
  const usageQuery = useTeamUsage(open ? teamId : null);
  const canAiImport =
    usageQuery.isSuccess && (usageQuery.data?.features.ai_song_import ?? false);

  const [restored] = useState(() => readImportDraft(storageKey));
  const completed = useRef(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [step, setStep] = useState<ImportStep>(restored ? "preview" : "source");
  const [sourceMode, setSourceMode] = useState<ImportSourceMode>("url");
  const [url, setUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<SongImportPreviewRead | null>(restored?.preview ?? null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(restored?.title ?? "");
  const [artist, setArtist] = useState(restored?.artist ?? "");
  const [defaultKey, setDefaultKey] = useState(restored?.defaultKey ?? "");
  const [originalKey, setOriginalKey] = useState(restored?.originalKey ?? "");
  const [bpm, setBpm] = useState(restored?.bpm ?? "");
  const [meter, setMeter] = useState(restored?.meter ?? "");
  const [tags, setTags] = useState(restored?.tags ?? "");
  const [content, setContent] = useState(restored?.content ?? "");
  const [versionKey, setVersionKey] = useState(restored?.versionKey ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !confirmMutation.isPending) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose, confirmMutation.isPending]);

  useLayoutEffect(() => {
    if (!preview || completed.current) return;
    const draft: ImportDraft = { preview, title, artist, defaultKey, originalKey, bpm, meter, tags, content, versionKey };
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, draft }));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }, [storageKey, preview, title, artist, defaultKey, originalKey, bpm, meter, tags, content, versionKey]);

  useEffect(() => {
    setSelectedFile(null);
    setFormError(null);
  }, [sourceMode]);

  const warnings = useMemo(() => preview?.warnings ?? [], [preview]);

  if (!open) return null;

  const applyPreview = (data: SongImportPreviewRead) => {
    completed.current = false;
    setPreview(data);
    setTitle(data.title);
    setArtist(data.artist ?? "");
    setDefaultKey(data.default_key ?? "");
    setOriginalKey(data.original_key ?? "");
    setBpm(data.bpm != null ? String(data.bpm) : "");
    setMeter(data.meter ?? "");
    setContent(data.chordpro_content);
    setVersionKey(data.default_key ?? data.original_key ?? "");
    setStep("preview");
  };

  const validateFile = (file: File): string | null => {
    if (file.size > MAX_IMPORT_BYTES) {
      return "Файл больше 15 МБ";
    }
    return null;
  };

  const handleLoadPreview = async () => {
    setFormError(null);
    try {
      if (sourceMode === "url") {
        const data = await previewMutation.mutateAsync({ source: "url", url: url.trim() });
        applyPreview(data);
        return;
      }
      if (sourceMode === "text") {
        const data = await previewMutation.mutateAsync({ source: "text", raw_text: rawText });
        applyPreview(data);
        return;
      }
      if (!selectedFile) {
        setFormError("Выберите файл");
        return;
      }
      const fileError = validateFile(selectedFile);
      if (fileError) {
        setFormError(fileError);
        return;
      }
      if (sourceMode === "photo" && !canAiImport) {
        setFormError("Импорт фото доступен на тарифе Team");
        return;
      }
      const s3Key = await uploadImportFile(teamId, selectedFile);
      const data = await previewMutation.mutateAsync({
        source: "file",
        s3_key: s3Key,
      });
      applyPreview(data);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Не удалось разобрать источник";
      setFormError(message);
    }
  };

  const handleSave = async () => {
    setFormError(null);
    const chordError = validateChordProContent(content);
    if (chordError) {
      setFormError(chordError);
      return;
    }
    if (!title.trim()) {
      setFormError("Укажите название песни");
      return;
    }

    try {
      const song = await confirmMutation.mutateAsync({
        provider: preview?.provider,
        title: title.trim(),
        artist: artist.trim() || null,
        original_key: originalKey.trim() || null,
        default_key: defaultKey.trim() || null,
        bpm: parseOptionalInt(bpm),
        meter: meter.trim() || null,
        chordpro_content: content,
        source_url: preview?.source_url ?? (sourceMode === "url" ? url.trim() : null),
        tags: parseTagsInput(tags),
      });
      completed.current = true;
      try { localStorage.removeItem(storageKey); } catch { /* Закрываем после серверного сохранения. */ }
      setPreview(null);
      setStep("source");
      onClose();
      void navigate(`/t/${teamId}/songs/${song.id}`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Не удалось сохранить песню");
    }
  };

  const canParse =
    sourceMode === "url"
      ? Boolean(url.trim())
      : sourceMode === "text"
        ? Boolean(rawText.trim())
        : Boolean(selectedFile);

  const sourceHint =
    step === "source"
      ? "Ссылка, текст, PDF/Word или фото"
      : "Проверьте и сохраните";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm md:items-center md:p-5"
      role="presentation"
      onClick={() => { if (!confirmMutation.isPending) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="song-import-title"
        className="animate-riseIn flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-4xl border border-line bg-card shadow-warmLg md:rounded-4xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-lineSoft px-5 py-4">
          <div>
            <h2 id="song-import-title" className="font-display text-xl text-ink">
              Импорт песни
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">{sourceHint}</p>
          </div>
          <button
            type="button"
            disabled={confirmMutation.isPending}
            onClick={onClose}
            className="grid h-10 w-10 place-items-center rounded-full border border-line bg-paper text-inkSoft"
            aria-label="Закрыть"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-4">
          <fieldset disabled={confirmMutation.isPending} className="min-w-0 border-0 p-0">
          {step === "source" ? (
            <div className="space-y-4">
              <p className="text-[13px] leading-relaxed text-muted">
                Импорт для личного использования команды. Права на тексты — у правообладателей.
              </p>

              <div className="flex flex-wrap gap-2">
                <SourceTab active={sourceMode === "url"} onClick={() => setSourceMode("url")} label="Ссылка" />
                <SourceTab active={sourceMode === "text"} onClick={() => setSourceMode("text")} label="Текст" />
                <SourceTab active={sourceMode === "file"} onClick={() => setSourceMode("file")} label="Файл" />
                <SourceTab
                  active={sourceMode === "photo"}
                  onClick={() => setSourceMode("photo")}
                  label="Фото"
                  badge={!canAiImport ? "Team" : undefined}
                  disabled={!canAiImport}
                />
              </div>

              {sourceMode === "url" && (
                <label className="block">
                  <span className="text-[13px] font-semibold text-ink">URL песни</span>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder={EXAMPLE_URLS[0]}
                    className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-3 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
                  />
                  <p className="mt-2 text-[12px] text-muted">
                    HolyChords, KG-Music, Fonki — примеры:{" "}
                    {EXAMPLE_URLS.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => setUrl(example)}
                        className="mr-2 text-emberStrong underline"
                      >
                        {new URL(example).hostname}
                      </button>
                    ))}
                  </p>
                </label>
              )}

              {sourceMode === "text" && (
                <label className="block">
                  <span className="text-[13px] font-semibold text-ink">
                    Текст с аккордами (как на сайте)
                  </span>
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={12}
                    spellCheck={false}
                    placeholder={"1 куплет:\n        C             G\nТщетно искал…"}
                    className="mt-1.5 w-full rounded-2xl border border-line bg-paper px-3 py-3 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
                  />
                </label>
              )}

              {sourceMode === "file" && (
                <FilePicker
                  inputRef={fileInputRef}
                  accept={FILE_ACCEPT}
                  label="PDF или Word (.docx)"
                  hint="До 15 МБ. Текст извлекается автоматически."
                  file={selectedFile}
                  onChange={setSelectedFile}
                />
              )}

              {sourceMode === "photo" && (
                <>
                  {!canAiImport ? (
                    <p className="rounded-2xl bg-emberSoft px-3 py-2 text-[13px] text-ink">
                      Импорт фото с распознаванием аккордов доступен на тарифе Team.
                    </p>
                  ) : (
                    <FilePicker
                      inputRef={photoInputRef}
                      accept={PHOTO_ACCEPT}
                      label="Фото текста с аккордами"
                      hint="JPEG, PNG или WebP, до 15 МБ. Из медиатеки или камеры."
                      file={selectedFile}
                      onChange={setSelectedFile}
                    />
                  )}
                  {canAiImport ? <PhotoImportPreview file={selectedFile} /> : null}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p role="status" className="rounded-2xl bg-paper px-3 py-2 text-[13px] text-inkSoft">
                {storageFailed
                  ? "Браузер не смог сохранить черновик. Не закрывайте страницу до сохранения песни."
                  : restored
                    ? "Черновик импорта восстановлен. Правки сохраняются на этом устройстве."
                    : "Правки сохраняются в черновике на этом устройстве. Можно закрыть и продолжить позже."}
              </p>
              {preview?.confidence === "low" ? (
                <p className="rounded-2xl bg-emberSoft px-3 py-2 text-[13px] text-ink">
                  Есть неясные места. Сверьте текст, названия и позиции аккордов с оригиналом.
                </p>
              ) : null}
              {warnings.length > 0 && (
                <ul className="space-y-1 rounded-2xl bg-emberSoft px-3 py-2 text-[13px] text-ink">
                  {warnings.map((warning) => (
                    <li key={warning}>• {warning}</li>
                  ))}
                </ul>
              )}

              <SongEditorFields
                title={title}
                artist={artist}
                defaultKey={defaultKey}
                originalKey={originalKey}
                bpm={bpm}
                meter={meter}
                tags={tags}
                onTitleChange={setTitle}
                onArtistChange={setArtist}
                onDefaultKeyChange={setDefaultKey}
                onOriginalKeyChange={setOriginalKey}
                onBpmChange={setBpm}
                onMeterChange={setMeter}
                onTagsChange={setTags}
              />

              {/* Мастер — оверлей с собственной прокруткой, поэтому поверхность
                  правки здесь ниже: три вложенных скролла нечитаемы. */}
              <SongEditorChordSection
                content={content}
                versionKey={versionKey}
                onContentChange={setContent}
                onKeyChange={setVersionKey}
                error={formError}
                compact
              />
            </div>
          )}

          {formError && step === "source" && (
            <p className="mt-3 rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{formError}</p>
          )}
          </fieldset>
        </div>

        <footer className="flex shrink-0 gap-2 border-t border-lineSoft px-5 py-4">
          {step === "preview" && (
            <button
              type="button"
              disabled={confirmMutation.isPending}
              onClick={() => setStep("source")}
              className="min-h-11 rounded-2xl border border-line bg-paper px-4 text-[14px] font-semibold text-ink"
            >
              Назад
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              disabled={confirmMutation.isPending}
              onClick={onClose}
              className="min-h-11 rounded-2xl border border-line bg-paper px-4 text-[14px] font-semibold text-ink"
            >
              Закрыть
            </button>
            {step === "source" ? (
              <button
                type="button"
                disabled={previewMutation.isPending || !canParse}
                onClick={() => void handleLoadPreview()}
                className="min-h-11 rounded-2xl bg-ink px-5 text-[14px] font-semibold text-paper disabled:opacity-50"
              >
                {previewMutation.isPending ? "Загружаем…" : "Разобрать"}
              </button>
            ) : (
              <button
                type="button"
                disabled={confirmMutation.isPending}
                onClick={() => void handleSave()}
                className="min-h-11 rounded-2xl bg-ink px-5 text-[14px] font-semibold text-paper disabled:opacity-50"
              >
                {confirmMutation.isPending ? "Сохраняем…" : "Сохранить"}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

function SourceTab({
  active,
  onClick,
  label,
  badge,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  badge?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
        active ? "bg-ink text-paper" : "border border-line bg-paper text-muted"
      }`}
    >
      {label}
      {badge ? (
        <span className="rounded-full bg-emberSoft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emberStrong">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

function FilePicker({
  inputRef,
  accept,
  label,
  hint,
  file,
  onChange,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  accept: string;
  label: string;
  hint: string;
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  return (
    <div className="block">
      <span className="text-[13px] font-semibold text-ink">{label}</span>
      <p className="mt-0.5 text-[12px] text-muted">{hint}</p>
      <input
        ref={inputRef as React.Ref<HTMLInputElement>}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="mt-2 inline-flex min-h-11 items-center rounded-2xl border border-line bg-paper px-4 py-2.5 text-[14px] font-semibold text-ink transition active:scale-[0.98] hover:border-ember/40"
      >
        {file ? "Выбрать другой файл" : "Выберите файл"}
      </button>
      {file ? (
        <p className="mt-2 text-[12px] text-muted">
          {file.name} · {(file.size / 1024).toFixed(0)} КБ
        </p>
      ) : null}
    </div>
  );
}
