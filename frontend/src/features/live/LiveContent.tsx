import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { TransposeControls } from "@/features/chords/components";
import { renderChordPro } from "@/features/chords/transform";
import { useChordControls } from "@/features/chords/useChordControls";
import { ArrowLeft, Scroll, TextSize } from "@/design/icons";
import { ChordProWithSectionNotes } from "@/features/prepare/ChordProWithSectionNotes";
import { useSongViewPreset } from "@/features/prepare/hooks";
import { StructureNav } from "@/features/prepare/StructureNav";
import {
  filterBlocksForPreset,
  listSections,
} from "@/features/prepare/sectionNotes";
import type { PrepViewPreset } from "@/features/prepare/types";
import { useLiveData } from "@/features/live/hooks";
import type { LiveSong } from "@/features/live/types";

interface LiveContentProps {
  teamId: string;
  eventId: string;
}

type TextSizeOption = "md" | "lg" | "xl";

const PRESETS: { id: PrepViewPreset; label: string }[] = [
  { id: "full", label: "Полный" },
  { id: "lyrics", label: "Текст" },
  { id: "structure", label: "Структура" },
];

/** Режим служения: крупный ChordPro, навигация по сет-листу, автоскролл. */
export function LiveContent({ teamId, eventId }: LiveContentProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const liveQuery = useLiveData(teamId, eventId);

  const songs = liveQuery.data?.songs ?? [];
  const initialIndex = parseSongIndex(searchParams.get("song"), songs.length);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [textSize, setTextSize] = useState<TextSizeOption>("lg");
  const [autoScroll, setAutoScroll] = useState(false);
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const currentSong = songs[currentIndex];
  const prefsMutation = useSongViewPreset(teamId, currentSong?.song_id ?? "", eventId);
  const [presetOverride, setPresetOverride] = useState<PrepViewPreset | null>(null);
  const preset = presetOverride ?? currentSong?.prep_view_preset ?? "full";

  useEffect(() => {
    setPresetOverride(null);
    setActiveSection(null);
  }, [currentIndex]);

  useEffect(() => {
    setCurrentIndex(parseSongIndex(searchParams.get("song"), songs.length));
  }, [searchParams, songs.length]);

  const goToSong = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, songs.length - 1));
      setCurrentIndex(clamped);
      setSearchParams({ song: String(clamped) }, { replace: true });
    },
    [songs.length, setSearchParams],
  );

  const songKey = currentSong?.key ?? "C";
  const controls = useChordControls(songKey);

  useEffect(() => {
    if (currentSong?.key) {
      controls.resetKey(currentSong.key);
    }
  }, [currentSong?.key, controls.resetKey]);

  const rendered = useMemo(() => {
    if (!currentSong?.content) return null;
    return renderChordPro(currentSong.content, {
      fallbackKey: currentSong.key,
      targetKey: controls.targetKey,
      displayMode: controls.displayMode,
    });
  }, [currentSong, controls.targetKey, controls.displayMode]);

  const displayBlocks = useMemo(() => {
    if (!rendered) return [];
    return filterBlocksForPreset(rendered.blocks, preset);
  }, [rendered, preset]);

  const notesByIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const note of currentSong?.section_notes ?? []) {
      map.set(note.section_index, note.note);
    }
    return map;
  }, [currentSong?.section_notes]);

  const sections = useMemo(
    () => listSections(rendered?.blocks ?? [], notesByIndex),
    [rendered?.blocks, notesByIndex],
  );

  const scrollToSection = (sectionIndex: number) => {
    setActiveSection(sectionIndex);
    document.getElementById(`prep-section-${sectionIndex}`)?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (!autoScroll || !scrollRef.current) return undefined;
    const container = scrollRef.current;
    const interval = window.setInterval(() => {
      container.scrollTop += 1;
    }, 50);
    return () => window.clearInterval(interval);
  }, [autoScroll, currentIndex]);

  useEffect(() => {
    if ("wakeLock" in navigator) {
      void navigator.wakeLock.request("screen").catch(() => undefined);
    }
  }, []);

  const handleTouchStart = (event: TouchEvent) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = (event.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    if (Math.abs(delta) > 60) {
      goToSong(delta < 0 ? currentIndex + 1 : currentIndex - 1);
    }
    touchStartX.current = null;
  };

  if (liveQuery.isPending) {
    return (
      <div className="grain flex min-h-screen items-center justify-center bg-stage text-stageText">
        <ScreenLoading label="Загружаем режим служения…" />
      </div>
    );
  }

  if (liveQuery.isError || !liveQuery.data) {
    return (
      <div className="grain flex min-h-screen items-center justify-center bg-stage p-6 text-stageText">
        <ScreenError
          title="Не удалось открыть режим служения"
          description={liveQuery.error?.message}
          action={
            <button
              type="button"
              onClick={() => void liveQuery.refetch()}
              className="rounded-2xl bg-ember px-5 py-2.5 text-[14px] font-semibold text-white"
            >
              Повторить
            </button>
          }
        />
      </div>
    );
  }

  if (songs.length === 0) {
    return (
      <div className="grain flex min-h-screen items-center justify-center bg-stage p-6 text-stageText">
        <ScreenEmpty
          title="Сет-лист пуст"
          description="Добавьте песни в сет-лист служения, чтобы открыть live mode."
          action={
            <Link
              to={`/t/${teamId}/events/${eventId}`}
              className="inline-block rounded-2xl bg-ember px-5 py-2.5 text-[14px] font-semibold text-white"
            >
              К служению
            </Link>
          }
        />
      </div>
    );
  }

  const nextSong = songs[currentIndex + 1];
  const visibleHints = filterHints(currentSong, liveQuery.data.my_role_ids);
  const showTranspose = preset === "full";

  return (
    <div
      className="grain flex min-h-screen w-full flex-col bg-stage text-stageText"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-stageLine bg-stage/85 px-4 py-3 backdrop-blur md:px-8">
        <button
          type="button"
          onClick={() => navigate(`/t/${teamId}/events/${eventId}`)}
          aria-label="Назад к служению"
          className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-stageText transition active:scale-95"
        >
          <ArrowLeft width={18} height={18} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
            {currentIndex + 1} из {songs.length}
            {nextSong ? ` · следующая: ${nextSong.title}` : ""}
          </p>
          <h1 className="truncate font-display text-xl leading-none">{currentSong?.title}</h1>
        </div>
      </header>

      {preset === "structure" && (
        <div className="border-b border-stageLine bg-stage/85 px-4 py-2 backdrop-blur lg:hidden">
          <StructureNav
            sections={sections}
            activeIndex={activeSection}
            onSelect={scrollToSection}
            variant="stage"
            layout="chips"
          />
        </div>
      )}

      <div ref={scrollRef} className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-5 py-6 md:px-8">
        {currentIndex === 0 && liveQuery.data?.setlist_notes && (
          <p className="mb-5 rounded-2xl border border-stageLine bg-white/5 px-4 py-3 text-[14px] text-stageDim">
            {liveQuery.data.setlist_notes}
          </p>
        )}
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {showTranspose && (
            <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-sm font-bold text-chord">
              {controls.displayMode === "nashville" ? "Nashville" : controls.targetKey}
            </span>
          )}
          {currentSong?.bpm && (
            <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
              {currentSong.bpm} BPM
            </span>
          )}
        </div>

        {!currentSong?.content ? (
          <ScreenEmpty title="Нет текста" description="ChordPro для этой песни не найден." />
        ) : (
          <div className="flex gap-6">
            {preset === "structure" && (
              <div className="hidden lg:block">
                <StructureNav
                  sections={sections}
                  activeIndex={activeSection}
                  onSelect={scrollToSection}
                  variant="stage"
                  layout="sidebar"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <ChordProWithSectionNotes
                blocks={displayBlocks}
                sectionNotes={currentSong.section_notes ?? []}
                readOnly
                variant="stage"
                textSize={textSize}
              />
            </div>
          </div>
        )}

        {visibleHints.length > 0 && (
          <div className="mt-7 space-y-3">
            {visibleHints.map((hint) => (
              <div
                key={`${hint.team_role_id}-${hint.title}`}
                className="rounded-3xl border border-glow/30 bg-glow/10 p-4"
              >
                <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-glow">
                  {hint.title}
                </p>
                {hint.note && (
                  <p className="mt-2 text-[15px] leading-relaxed text-stageText/90">{hint.note}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {currentSong?.item_notes && (
          <p className="mt-5 rounded-2xl bg-white/5 p-3 text-[14px] text-stageDim">
            {currentSong.item_notes}
          </p>
        )}

        {currentSong?.transition && currentIndex < songs.length - 1 && (
          <p className="mt-3 text-[13px] text-stageDim">
            Переход к следующей: {currentSong.transition}
          </p>
        )}
      </div>

      <footer className="sticky bottom-0 border-t border-stageLine bg-stage/90 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-3">
          <SongStepper
            current={currentIndex}
            total={songs.length}
            onPrev={() => goToSong(currentIndex - 1)}
            onNext={() => goToSong(currentIndex + 1)}
          />

          <div className="overflow-x-auto">
            <div className="flex min-w-max gap-1 rounded-full bg-white/10 p-1">
              {PRESETS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  disabled={!currentSong || prefsMutation.isPending}
                  onClick={() => {
                    setPresetOverride(tab.id);
                    if (currentSong) {
                      prefsMutation.mutate(tab.id);
                    }
                  }}
                  className={`min-h-9 shrink-0 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 ${
                    preset === tab.id ? "bg-ember text-white" : "text-stageText/80"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {showTranspose && (
              <TransposeControls
                targetKey={controls.targetKey}
                displayMode={controls.displayMode}
                onTranspose={controls.transpose}
                onToggleNashville={controls.toggleNashville}
                variant="stage"
              />
            )}

            <button
              type="button"
              onClick={() => setAutoScroll((value) => !value)}
              aria-pressed={autoScroll}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-3 text-[15px] font-semibold transition active:scale-[0.98] ${
                autoScroll ? "bg-ember text-white shadow-glow" : "bg-white/10 text-stageText"
              }`}
            >
              <Scroll width={17} height={17} /> Автоскролл
            </button>

            <button
              type="button"
              onClick={() =>
                setTextSize((size) => (size === "md" ? "lg" : size === "lg" ? "xl" : "md"))
              }
              aria-label="Изменить размер текста"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-stageText transition active:scale-95"
            >
              <TextSize width={19} height={19} />
            </button>
          </div>

          <p className="text-center text-[11px] text-stageDim">кэшируется офлайн · свайп для смены песни</p>
        </div>
      </footer>
    </div>
  );
}

function SongStepper({
  current,
  total,
  onPrev,
  onNext,
}: {
  current: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2" role="navigation" aria-label="Навигация по сет-листу">
      <button
        type="button"
        onClick={onPrev}
        disabled={current <= 0}
        className="rounded-full bg-white/10 px-4 py-2 text-[13px] font-semibold text-stageText disabled:opacity-40"
      >
        ← Пред.
      </button>
      <span className="font-mono text-[12px] text-stageDim">
        {current + 1} / {total}
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={current >= total - 1}
        className="rounded-full bg-white/10 px-4 py-2 text-[13px] font-semibold text-stageText disabled:opacity-40"
      >
        След. →
      </button>
    </div>
  );
}

function parseSongIndex(value: string | null, length: number): number {
  if (!value || length === 0) return 0;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.min(parsed, length - 1));
}

function filterHints(song: LiveSong | undefined, myRoleIds: string[]) {
  if (!song) return [];
  if (myRoleIds.length === 0) {
    return song.hints.filter((h) => !h.team_role_id);
  }
  return song.hints.filter(
    (h) => !h.team_role_id || (h.team_role_id && myRoleIds.includes(h.team_role_id)),
  );
}
