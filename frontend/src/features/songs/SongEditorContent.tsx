import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ArrowLeft } from "@/design/icons";
import { Eyebrow } from "@/design/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { songsApi } from "@/features/songs/api";
import { validateChordProContent } from "@/features/songs/chordProValidation";
import {
  SongEditorFields,
  SongEditorSourcesSection,
  emptyDraftSource,
  parseOptionalInt,
  parseTagsInput,
  type DraftSource,
} from "@/features/songs/SongEditorSections";
import { SongEditorChordSection } from "@/features/songs/SongEditorChordSection";
import { invalidateSongCaches, useSongDetail } from "@/features/songs/hooks";
import { saveSongSources } from "@/features/songs/saveSongSources";
import { useSongEditorDraft } from "@/features/songs/useSongEditorDraft";
import { ApiError } from "@/lib/api";

interface SongEditorContentProps {
  teamId: string;
  songId: string;
}

/** Редактор песни: создание (`songId=new`) и правка существующей. */
export function SongEditorContent({ teamId, songId }: SongEditorContentProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isNew = songId === "new";
  const songQuery = useSongDetail(teamId, isNew ? null : songId);
  const form = useSongEditorDraft({ userId: user?.id ?? null, teamId, songId, song: songQuery.data });
  const [formError, setFormError] = useState<string | null>(null);
  const [limitError, setLimitError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isNew && songQuery.isPending) {
    return <ScreenLoading label="Загружаем песню…" />;
  }

  if (!isNew && !songQuery.data) {
    return (
      <ScreenError
        title="Не удалось загрузить песню"
        description={songQuery.error?.message}
        action={
          <button
            type="button"
            onClick={() => void songQuery.refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  if (!form.ready) return <ScreenLoading label="Открываем редактор…" />;

  const handleSave = async () => {
    setFormError(null);
    setLimitError(false);
    form.setChordError(null);

    const title = form.title.trim();
    if (!title) {
      setFormError("Укажите название песни");
      return;
    }

    const chordValidation = validateChordProContent(form.content);
    if (chordValidation) {
      form.setChordError(chordValidation);
      return;
    }

    const payload = {
      title,
      artist: form.artist.trim() || null,
      default_key: form.defaultKey.trim() || null,
      original_key: form.originalKey.trim() || null,
      bpm: parseOptionalInt(form.bpm),
      meter: form.meter.trim() || null,
      tags: parseTagsInput(form.tags),
    };

    setSaving(true);
    try {
      let targetSongId = songId;
      if (isNew) {
        const created = await songsApi.create(teamId, payload);
        targetSongId = created.id;
      } else {
        await songsApi.update(teamId, songId, payload);
      }

      const contentChanged = isNew
        || form.content !== form.initialSnapshot.content
        || form.versionKey !== form.initialSnapshot.versionKey;
      if (contentChanged) {
        await songsApi.addVersion(teamId, targetSongId, {
          content: form.content.trim(),
          key: form.versionKey.trim() || payload.default_key,
          is_primary: true,
        });
      }

      await saveSongSources({
        teamId,
        songId: targetSongId,
        songTitle: payload.title,
        songArtist: payload.artist,
        songOriginalKey: payload.original_key,
        songDefaultKey: payload.default_key,
        initialSourceIds: form.initialSnapshot.sources.flatMap((source) => source.id ? [source.id] : []),
        sources: form.sources,
      });

      form.completeDraft();
      invalidateSongCaches(queryClient, teamId, targetSongId);
      await queryClient.refetchQueries({
        queryKey: ["teams", teamId, "songs", targetSongId],
      });

      navigate(`/t/${teamId}/songs/${targetSongId}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setLimitError(err.code === "limit_reached");
      } else {
        setFormError("Не удалось сохранить песню");
        setLimitError(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isNew) return;
    if (!window.confirm("Удалить песню? Это действие нельзя отменить.")) return;

    setDeleting(true);
    setFormError(null);
    try {
      await songsApi.delete(teamId, songId);
      form.completeDraft(true);
      invalidateSongCaches(queryClient, teamId, songId);
      navigate(`/t/${teamId}/songs`, { replace: true });
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Не удалось удалить песню. Возможно, она используется в сет-листе.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const updateSource = (index: number, field: keyof DraftSource, value: string) => {
    form.setSources((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    );
  };

  return (
    <>
      <header className="animate-riseIn flex items-start gap-3">
        <Link
          to={isNew ? `/t/${teamId}/songs` : `/t/${teamId}/songs/${songId}`}
          aria-label="Назад"
          className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div>
          <Eyebrow>{isNew ? "Новая песня" : "Редактор"}</Eyebrow>
          <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">
            {isNew ? "Добавить песню" : form.title || "Редактирование"}
          </h1>
        </div>
      </header>

      {(!form.storageAvailable || form.dirty || form.restored) && (
        <p role="status" className="mt-3 text-[13px] text-muted">
          {!form.storageAvailable
            ? "Черновик не сохраняется на устройстве. Сохраните песню перед выходом."
            : form.restored
              ? "Черновик восстановлен. Изменения сохраняются на этом устройстве."
              : "Черновик сохранён на этом устройстве."}
        </p>
      )}
      {form.serverChanged && (
        <p role="alert" className="mt-3 rounded-2xl border border-claretSoft bg-claretSoft px-4 py-3 text-[13px] text-claret">
          Песня на сервере изменилась с начала редактирования. Ваши изменения остались
          в редакторе; проверьте их перед сохранением.
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        aria-busy={saving || deleting}
        className="mt-6 pb-10"
      >
        <fieldset disabled={saving || deleting} className="min-w-0 space-y-5 border-0 p-0">
          <SongEditorFields
            title={form.title}
            artist={form.artist}
            defaultKey={form.defaultKey}
            originalKey={form.originalKey}
            bpm={form.bpm}
            meter={form.meter}
            tags={form.tags}
            onTitleChange={form.setTitle}
            onArtistChange={form.setArtist}
            onDefaultKeyChange={form.setDefaultKey}
            onOriginalKeyChange={form.setOriginalKey}
            onBpmChange={form.setBpm}
            onMeterChange={form.setMeter}
            onTagsChange={form.setTags}
          />

          <SongEditorChordSection
            content={form.content}
            versionKey={form.versionKey}
            onContentChange={form.setContent}
            onKeyChange={form.setVersionKey}
            error={form.chordError}
          />

          <SongEditorSourcesSection
            sources={form.sources}
            onAdd={() => form.setSources((prev) => [...prev, emptyDraftSource()])}
            onChange={updateSource}
            onRemove={(index) =>
              form.setSources((prev) => prev.filter((_, i) => i !== index))
            }
          />

          {formError && (
            <div className="rounded-2xl bg-claretSoft px-4 py-3 text-[13px] text-claret">
              <p>{formError}</p>
              {limitError && (
                <Link
                  to="/profile/subscription"
                  className="mt-2 inline-block font-semibold underline underline-offset-2"
                >
                  Выбрать тариф
                </Link>
              )}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 flex-1 rounded-2xl bg-ink px-5 py-3.5 text-[15px] font-semibold text-paper shadow-warm disabled:opacity-50"
            >
              {saving ? "Сохраняем…" : "Сохранить"}
            </button>
            {!isNew && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="min-h-11 rounded-2xl border border-claretSoft bg-claretSoft/40 px-5 py-3.5 text-[15px] font-semibold text-claret disabled:opacity-50"
              >
                {deleting ? "Удаляем…" : "Удалить"}
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </>
  );
}
