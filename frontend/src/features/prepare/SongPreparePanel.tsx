import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { ToastBanner } from "@/components/ToastBanner";
import { ScreenEmpty } from "@/components/ScreenState";
import { TransposeControls } from "@/features/chords/components";
import { renderChordPro } from "@/features/chords/transform";
import { useChordControls } from "@/features/chords/useChordControls";
import { ChordProWithSectionNotes } from "@/features/prepare/ChordProWithSectionNotes";
import { StructureNav } from "@/features/prepare/StructureNav";
import {
  filterBlocksForPreset,
  listSections,
} from "@/features/prepare/sectionNotes";
import {
  prepareKeys,
  useSongPrepContext,
  useSongViewPreset,
  useUpsertSectionNote,
} from "@/features/prepare/hooks";
import type { PrepViewPreset, PrepareMaterialRead } from "@/features/prepare/types";
import { MaterialRow } from "@/features/songs/MaterialRow";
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
import type { MaterialProgressStatus, MaterialRead } from "@/features/songs/types";

const PRESETS: { id: PrepViewPreset; label: string }[] = [
  { id: "full", label: "Полный" },
  { id: "lyrics", label: "Текст" },
  { id: "chords", label: "Аккорды" },
  { id: "structure", label: "Структура" },
];

interface SongPreparePanelProps {
  teamId: string;
  songId: string;
  canEdit: boolean;
}

/** Панель подготовки: разборы, пресеты вида, заметки к секциям. */
export function SongPreparePanel({ teamId, songId, canEdit }: SongPreparePanelProps) {
  const queryClient = useQueryClient();
  const prepQuery = useSongPrepContext(teamId, songId);
  const songQuery = useSongDetail(teamId, songId);
  const rolesQuery = useTeamRoles(teamId);
  const materialsQuery = useSongMaterials(teamId, songId, canEdit);
  const progressMutation = useSetMaterialProgress(teamId, songId);
  const createMaterial = useCreateMaterial(teamId, songId);
  const deleteMaterial = useDeleteMaterial(teamId, songId);
  const prefsMutation = useSongViewPreset(teamId, songId);
  const noteMutation = useUpsertSectionNote(teamId, songId);
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  const activeEvent = prepQuery.data?.active_event ?? null;

  const version = songQuery.data ? pickPrimaryVersion(songQuery.data.versions) : null;
  const initialKey =
    activeEvent?.key ??
    version?.key ??
    songQuery.data?.default_key ??
    songQuery.data?.original_key ??
    "C";
  const controls = useChordControls(initialKey);

  const preset = prepQuery.data?.prep_view_preset ?? "full";
  const sectionNotes = prepQuery.data?.section_notes ?? [];

  const rendered = useMemo(() => {
    if (!version?.content) return null;
    return renderChordPro(version.content, {
      fallbackKey: version.key ?? songQuery.data?.default_key,
      targetKey: controls.targetKey,
      displayMode: controls.displayMode,
    });
  }, [version, songQuery.data?.default_key, controls.targetKey, controls.displayMode]);

  const displayBlocks = useMemo(() => {
    if (!rendered) return [];
    return filterBlocksForPreset(rendered.blocks, preset);
  }, [rendered, preset]);

  const notesByIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const note of sectionNotes) {
      map.set(note.section_index, note.note);
    }
    return map;
  }, [sectionNotes]);

  const sections = useMemo(
    () => listSections(rendered?.blocks ?? [], notesByIndex),
    [rendered?.blocks, notesByIndex],
  );

  const roleNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const role of rolesQuery.data ?? []) {
      map.set(role.id, role.name);
    }
    return map;
  }, [rolesQuery.data]);

  const eventMaterials = activeEvent?.materials ?? [];
  const libraryMaterials = materialsQuery.data ?? [];
  const displayMaterials: Array<MaterialRead & { progress?: MaterialProgressStatus }> =
    activeEvent ? eventMaterials.map((m) => materialToRow(m, songId)) : libraryMaterials;
  const showMaterialProgress = Boolean(activeEvent) || !canEdit;

  const showTranspose = preset === "full" || preset === "chords";

  const handleProgress = (materialId: string, status: MaterialProgressStatus) => {
    progressMutation.mutate(
      { materialId, status },
      {
        onSettled: () => {
          void queryClient.invalidateQueries({ queryKey: prepareKeys.prepContext(teamId, songId) });
          if (activeEvent) {
            void queryClient.invalidateQueries({
              queryKey: prepareKeys.event(teamId, activeEvent.event_id),
            });
          }
        },
      },
    );
  };

  const scrollToSection = (sectionIndex: number) => {
    setActiveSection(sectionIndex);
    document.getElementById(`prep-section-${sectionIndex}`)?.scrollIntoView({ behavior: "smooth" });
  };

  if (prepQuery.isPending || songQuery.isPending) {
    return null;
  }

  return (
    <>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start">
        <section className="min-w-0 animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm">
          <h2 className="font-display text-xl text-ink">Разборы</h2>
          {activeEvent && (
            <p className="mt-1 text-[13px] text-muted">
              К служению «{activeEvent.title}» ·{" "}
              {new Date(activeEvent.service_datetime).toLocaleDateString("ru-RU", {
                day: "numeric",
                month: "short",
              })}
            </p>
          )}

          {canEdit ? (
            <>
              {materialsQuery.isError ? (
                <p className="mt-4 text-[13px] text-claret">Не удалось загрузить материалы</p>
              ) : (
                <>
                  <SongMaterialsSection
                    materials={displayMaterials}
                    roles={rolesQuery.data ?? []}
                    canManage
                    showProgress={showMaterialProgress}
                    onProgress={showMaterialProgress ? handleProgress : undefined}
                    onAddClick={() => setShowAddMaterial(true)}
                    onDelete={(materialId) => deleteMaterial.mutate(materialId)}
                    deletePending={deleteMaterial.isPending}
                  />
                  {showAddMaterial && (
                    <SongMaterialsAddForm
                      teamId={teamId}
                      roles={rolesQuery.data ?? []}
                      onCancel={() => setShowAddMaterial(false)}
                      onSubmit={async (payload) => {
                        await createMaterial.mutateAsync(payload);
                        setShowAddMaterial(false);
                      }}
                    />
                  )}
                </>
              )}
            </>
          ) : displayMaterials.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted">Для ваших функций разборы не добавлены.</p>
          ) : (
            <div className="mt-4 overflow-hidden rounded-3xl border border-line">
              {displayMaterials.map((material, index) => {
                const roleName = material.team_role_id
                  ? roleNameById.get(material.team_role_id) ?? null
                  : null;
                return (
                  <MaterialRow
                    key={material.id}
                    material={material}
                    roleName={roleName}
                    isLast={index === displayMaterials.length - 1}
                    showProgress
                    onProgress={handleProgress}
                  />
                );
              })}
            </div>
          )}
        </section>

        <section className="min-w-0 animate-riseIn rounded-4xl border border-line bg-card p-5 shadow-warm md:p-6">
          <h2 className="font-display text-xl text-ink">Мой вид</h2>

          <div className="mt-4 overflow-x-auto">
            <div className="flex min-w-max gap-1 rounded-full border border-line bg-paper p-1 sm:min-w-0">
              {PRESETS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => prefsMutation.mutate(tab.id)}
                  disabled={prefsMutation.isPending}
                  className={`min-h-9 shrink-0 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 sm:flex-1 sm:px-2 sm:text-[13px] ${
                    preset === tab.id ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {showTranspose && (
            <div className="mt-4">
              <TransposeControls
                targetKey={controls.targetKey}
                displayMode={controls.displayMode}
                onTranspose={controls.transpose}
                onToggleNashville={controls.toggleNashville}
              />
            </div>
          )}

          {!version?.content ? (
            <div className="mt-4">
              <ScreenEmpty title="Нет текста" description="ChordPro для этой песни не найден." />
            </div>
          ) : (
            <div className="mt-5">
              {preset === "structure" && (
                <div className="mb-4 lg:hidden">
                  <StructureNav
                    sections={sections}
                    activeIndex={activeSection}
                    onSelect={scrollToSection}
                    layout="chips"
                  />
                </div>
              )}
              <div className="flex gap-5">
                {preset === "structure" && (
                  <div className="hidden lg:block">
                    <StructureNav
                      sections={sections}
                      activeIndex={activeSection}
                      onSelect={scrollToSection}
                      layout="sidebar"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <ChordProWithSectionNotes
                    blocks={displayBlocks}
                    sectionNotes={sectionNotes}
                    savePending={noteMutation.isPending}
                    onSaveNote={(sectionIndex, sectionTitle, note) => {
                      noteMutation.mutate(
                        { sectionIndex, data: { section_title: sectionTitle, note } },
                        {
                          onError: (err) => {
                            setNoteError(
                              err instanceof Error ? err.message : "Не удалось сохранить пометку",
                            );
                          },
                        },
                      );
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {noteError && <ToastBanner message={noteError} onDismiss={() => setNoteError(null)} />}
    </>
  );
}

function materialToRow(m: PrepareMaterialRead, songId: string): MaterialRead & { progress?: MaterialProgressStatus } {
  return {
    id: m.id,
    song_id: songId,
    team_role_id: m.team_role_id,
    kind: m.kind,
    url: m.url,
    file_id: m.file_id,
    title: m.title,
    note: m.note,
    created_at: "",
    progress: m.progress,
  };
}
