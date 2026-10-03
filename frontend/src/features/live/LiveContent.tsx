import { useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { useNavigate } from "react-router-dom";

import { renderChordPro } from "@/features/chords/transform";
import { useChordControls } from "@/features/chords/useChordControls";
import { useSongViewPreset } from "@/features/prepare/hooks";
import { filterBlocksForPreset, listSections } from "@/features/prepare/sectionNotes";
import type { PrepViewPreset } from "@/features/prepare/types";
import { useLiveData } from "@/features/live/hooks";
import { LiveFooter } from "@/features/live/LiveFooter";
import { LiveHeader } from "@/features/live/LiveHeader";
import { LiveSettingsSheet } from "@/features/live/LiveSettingsSheet";
import { LiveSongBody } from "@/features/live/LiveSongBody";
import type { LiveSong } from "@/features/live/types";
import { renderLiveUnavailableState } from "@/features/live/liveUnavailableState";
import { useAutoScroll } from "@/features/live/useAutoScroll";
import { useLivePrefs } from "@/features/live/useLivePrefs";
import { useLiveSongNavigation } from "@/features/live/useLiveSongNavigation";
import { useLiveViewport } from "@/features/live/useLiveViewport";

interface LiveContentProps {
  teamId: string;
  eventId: string;
}

/** Режим служения: крупный ChordPro, навигация по сет-листу, автоскролл. */
export function LiveContent({ teamId, eventId }: LiveContentProps) {
  const navigate = useNavigate();
  useLiveViewport();
  const liveQuery = useLiveData(teamId, eventId);

  const songs = liveQuery.data?.songs ?? [];
  const { currentIndex, goToSong } = useLiveSongNavigation(songs.length);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const { textSize, autoScrollSpeed, setTextSize, setAutoScrollSpeed } = useLivePrefs();
  const autoScroll = useAutoScroll({ containerRef: scrollRef, speed: autoScrollSpeed, resetKey: currentIndex });

  const currentSong = songs[currentIndex];
  const prefsMutation = useSongViewPreset(teamId, currentSong?.song_id ?? "", eventId);
  const [presetOverride, setPresetOverride] = useState<PrepViewPreset | null>(null);
  const preset = presetOverride ?? currentSong?.prep_view_preset ?? "full";

  useEffect(() => {
    setPresetOverride(null);
  }, [currentIndex]);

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

  useWakeLock();

  const handleTouchStart = (event: TouchEvent) => {
    const point = event.touches[0];
    touchStart.current = point ? { x: point.clientX, y: point.clientY } : null;
  };

  const handleTouchEnd = (event: TouchEvent) => {
    const point = event.changedTouches[0];
    if (!touchStart.current || !point) return;
    const deltaX = point.clientX - touchStart.current.x;
    const deltaY = point.clientY - touchStart.current.y;
    if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
      goToSong(deltaX < 0 ? currentIndex + 1 : currentIndex - 1);
    }
    touchStart.current = null;
  };

  const scrollToTop = () => {
    if (autoScroll.enabled) autoScroll.toggle();
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const unavailableState = renderLiveUnavailableState({ query: liveQuery, teamId, eventId });
  if (unavailableState) return unavailableState;
  if (!liveQuery.data) return null; // недостижимо: renderLiveUnavailableState уже покрыл этот случай

  const nextSong = songs[currentIndex + 1];
  const visibleHints = filterHints(currentSong, liveQuery.data.my_role_ids);
  const showTranspose = preset === "full" || preset === "chords";

  return (
    <div
      data-live-screen
      className="grain live-viewport !fixed inset-0 flex w-full flex-col overflow-clip bg-stage text-stageText"
    >
      <LiveHeader
        title={currentSong?.title ?? ""}
        currentIndex={currentIndex}
        total={songs.length}
        nextTitle={nextSong?.title ?? null}
        onBack={() => navigate(`/t/${teamId}/events/${eventId}`)}
        onScrollToTop={scrollToTop}
      />

      {/* <main> — лендмарк, прокрутка внутри: область без фокусируемых детей иначе
          недоступна с клавиатуры (стрелками и PageDown её не пролистать), а tabIndex
          на самом лендмарке ломает порядок фокуса. */}
      <main className="flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          tabIndex={0}
          role="group"
          aria-label="Текст и аккорды песни"
          className="stage-scroll mx-auto min-h-0 w-full max-w-4xl flex-1 overscroll-contain overflow-y-auto px-5 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-glow md:px-8"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => { touchStart.current = null; }}
        >
          {currentSong && (
            <LiveSongBody
              song={currentSong}
              displayBlocks={displayBlocks}
              preset={preset}
              showTranspose={showTranspose}
              targetKey={controls.targetKey}
              displayMode={controls.displayMode}
              sections={sections}
              notesByIndex={notesByIndex}
              textSize={textSize}
              setlistNotes={currentIndex === 0 ? liveQuery.data.setlist_notes : null}
              hasNextSong={currentIndex < songs.length - 1}
              hints={visibleHints}
            />
          )}
        </div>
      </main>

      <LiveFooter
        current={currentIndex}
        total={songs.length}
        onPrev={() => goToSong(currentIndex - 1)}
        onNext={() => goToSong(currentIndex + 1)}
        autoScrollEnabled={autoScroll.enabled}
        onToggleAutoScroll={autoScroll.toggle}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <LiveSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preset={preset}
        onSelectPreset={(next) => {
          setPresetOverride(next);
          if (currentSong) {
            prefsMutation.mutate(next);
          }
        }}
        presetPending={!currentSong || prefsMutation.isPending}
        showTranspose={showTranspose}
        targetKey={controls.targetKey}
        displayMode={controls.displayMode}
        onTranspose={controls.transpose}
        onToggleNashville={controls.toggleNashville}
        textSize={textSize}
        onTextSizeChange={setTextSize}
        autoScrollSpeed={autoScrollSpeed}
        onAutoScrollSpeedChange={setAutoScrollSpeed}
      />
    </div>
  );
}

/** Держит экран включённым в live mode; переприобретает lock после возврата на вкладку. */
function useWakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return undefined;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void next.release();
          return;
        }
        sentinel = next;
        // Браузер сам освобождает lock при скрытии вкладки — обнуляем ссылку,
        // чтобы возврат на вкладку не решил, что lock всё ещё держится.
        sentinel.addEventListener("release", () => {
          sentinel = null;
        });
      } catch {
        // Отклонено браузером (например, вкладка не активна) — не критично для live
      }
    };
    void acquire();

    const onVisibilityChange = () => {
      // Просим lock заново при каждом возврате на вкладку: повторный request безопасен,
      // даже если предыдущий сентинел ещё жив.
      if (document.visibilityState === "visible") {
        void acquire();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void sentinel?.release();
    };
  }, []);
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
