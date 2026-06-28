import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { ChordProSheet, TransposeControls } from "@/features/chords/components";
import { renderChordPro } from "@/features/chords/transform";
import { useChordControls } from "@/features/chords/useChordControls";
import { ArrowLeft, Clock } from "@/design/icons";
import { Eyebrow, RoleChip } from "@/design/ui";
import { SongCopyPanel } from "@/features/songs/SongCopyPanel";
import { SongMaterialsAddForm } from "@/features/songs/SongMaterialsAddForm";
import { SongMaterialsSection } from "@/features/songs/SongMaterialsSection";
import {
  pickPrimaryVersion,
  useCreateMaterial,
  useDeleteMaterial,
  useSetMaterialProgress,
  useSongDetail,
  useSongMaterials,
  useTeamRoles,
} from "@/features/songs/hooks";
import type { MaterialProgressStatus, SongDetailRead } from "@/features/songs/types";
import { useTeam } from "@/features/teams/TeamProvider";
import { isSongEditorPlus } from "@/lib/accessLevel";

interface SongDetailContentProps {
  teamId: string;
  songId: string;
  eventId?: string;
}

/** Детали песни: ChordPro, материалы, транспонирование. */
export function SongDetailContent({ teamId, songId, eventId }: SongDetailContentProps) {
  const { currentTeam } = useTeam();
  const canEdit = isSongEditorPlus(currentTeam?.access_level ?? "");
  const songQuery = useSongDetail(teamId, songId);
  const rolesQuery = useTeamRoles(teamId);
  const materialsQuery = useSongMaterials(teamId, songId, canEdit);
  const progressMutation = useSetMaterialProgress(teamId, songId);
  const createMaterial = useCreateMaterial(teamId, songId);
  const deleteMaterial = useDeleteMaterial(teamId, songId);
  const [showAddMaterial, setShowAddMaterial] = useState(false);

  const version = songQuery.data ? pickPrimaryVersion(songQuery.data.versions) : null;
  const initialKey =
    version?.key ?? songQuery.data?.default_key ?? songQuery.data?.original_key ?? "C";
  const controls = useChordControls(initialKey);

  useEffect(() => {
    controls.resetKey(initialKey);
  }, [initialKey, controls.resetKey]);

  const rendered = useMemo(() => {
    if (!version?.content) return null;
    return renderChordPro(version.content, {
      fallbackKey: version.key ?? songQuery.data?.default_key,
      targetKey: controls.targetKey,
      displayMode: controls.displayMode,
    });
  }, [version, songQuery.data?.default_key, controls.targetKey, controls.displayMode]);

  if (songQuery.isPending || materialsQuery.isPending) {
    return <ScreenLoading label="Загружаем песню…" />;
  }

  if (songQuery.isError || !songQuery.data) {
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

  const song = songQuery.data;
  const materials = materialsQuery.data ?? [];
  const roles = rolesQuery.data ?? [];

  const handleProgress = (materialId: string, status: MaterialProgressStatus) => {
    progressMutation.mutate({ materialId, status });
  };

  return (
    <>
      <SongHeader teamId={teamId} song={song} canEdit={canEdit} />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-ink px-3 py-1.5 font-mono text-[13px] font-bold text-paper shadow-warm">
          {controls.displayMode === "nashville" ? "Nashville" : controls.targetKey}
        </span>
        {song.tags.map((tag) => (
          <RoleChip key={tag}>{tag}</RoleChip>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start">
        <section className="min-w-0 animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm">
          <h2 className="font-display text-xl text-ink">Тональность и материалы</h2>
          <div className="mt-4">
            <p className="mb-2 text-[12px] font-semibold text-muted">Транспонирование</p>
            <TransposeControls
              targetKey={controls.targetKey}
              displayMode={controls.displayMode}
              onTranspose={controls.transpose}
              onToggleNashville={controls.toggleNashville}
            />
          </div>
          {rendered?.sourceKey && rendered.sourceKey !== controls.targetKey && (
            <p className="mt-4 text-[13px] text-muted">
              Оригинал: {rendered.sourceKey} → сейчас: {controls.targetKey}
            </p>
          )}

          {materialsQuery.isError ? (
            <p className="mt-4 text-[13px] text-claret">Не удалось загрузить материалы</p>
          ) : (
            <>
              <SongMaterialsSection
                materials={materials}
                roles={roles}
                canManage={canEdit}
                showProgress={!canEdit}
                onProgress={canEdit ? undefined : handleProgress}
                onAddClick={canEdit ? () => setShowAddMaterial(true) : undefined}
                onDelete={
                  canEdit
                    ? (materialId) => {
                        deleteMaterial.mutate(materialId);
                      }
                    : undefined
                }
                deletePending={deleteMaterial.isPending}
              />
              {showAddMaterial && (
                <SongMaterialsAddForm
                  teamId={teamId}
                  roles={roles}
                  onCancel={() => setShowAddMaterial(false)}
                  onSubmit={async (payload) => {
                    await createMaterial.mutateAsync(payload);
                    setShowAddMaterial(false);
                  }}
                />
              )}
            </>
          )}
        </section>

        <section className="min-w-0 animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm md:p-6">
          <h2 className="mb-5 font-display text-xl text-ink">Текст и аккорды</h2>
          {!version?.content ? (
            <ScreenEmpty
              title="Нет текста с аккордами"
              description="Для этой песни ещё не добавлена ChordPro-версия."
            />
          ) : (
            rendered && <ChordProSheet blocks={rendered.blocks} variant="day" />
          )}
        </section>
      </div>

      <SongCopyPanel teamId={teamId} songId={songId} songTitle={song.title} />

      {eventId && (
        <div className="mt-7 pb-8">
          <Link
            to={`/t/${teamId}/events/${eventId}/live`}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
          >
            Открыть режим служения
          </Link>
          <p className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[12px] text-muted">
            <Clock width={13} height={13} />
            кэшируется офлайн
          </p>
        </div>
      )}
    </>
  );
}

function SongHeader({
  teamId,
  song,
  canEdit,
}: {
  teamId: string;
  song: SongDetailRead;
  canEdit: boolean;
}) {
  const primarySource = song.sources.find((s) => s.url) ?? song.sources[0];
  const metaParts = [
    song.artist ? `Оригинал: ${song.artist}` : null,
    song.bpm ? `${song.bpm} BPM` : null,
    song.meter ?? null,
  ].filter(Boolean);

  return (
    <header className="animate-riseIn flex items-start gap-3">
      <Link
        to={`/t/${teamId}/songs`}
        aria-label="Назад к библиотеке"
        className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95 md:hidden"
      >
        <ArrowLeft width={18} height={18} />
      </Link>

      <div className="min-w-0 flex-1">
        <Eyebrow>Библиотека</Eyebrow>
        <h1 className="mt-0.5 font-display text-3xl text-ink md:text-4xl">{song.title}</h1>
        {metaParts.length > 0 && (
          <p className="mt-1 font-mono text-[12px] uppercase tracking-[0.12em] text-muted">
            {metaParts.join(" · ")}
          </p>
        )}
        {primarySource?.url && (
          <a
            href={primarySource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[12px] text-ember transition hover:text-emberStrong active:scale-95"
          >
            Открыть оригинал
          </a>
        )}
      </div>

      {canEdit && (
        <Link
          to={`/t/${teamId}/songs/${song.id}/edit`}
          className="shrink-0 rounded-2xl border border-line bg-card px-4 py-2.5 text-[14px] font-semibold text-ink shadow-warm transition active:scale-[0.98]"
        >
          Править
        </Link>
      )}
    </header>
  );
}
