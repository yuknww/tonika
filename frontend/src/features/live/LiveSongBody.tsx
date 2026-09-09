import { ScreenEmpty } from "@/components/ScreenState";
import type { ChordProBlock, ChordDisplayMode } from "@/features/chords/types";
import { ChordProWithSectionNotes } from "@/features/prepare/ChordProWithSectionNotes";
import type { SectionNavItem } from "@/features/prepare/sectionNotes";
import type { PrepViewPreset } from "@/features/prepare/types";
import { StructureView } from "@/features/live/StructureView";
import type { LiveSong } from "@/features/live/types";
import type { LiveTextSize } from "@/features/live/useLivePrefs";

interface LiveSongBodyProps {
  song: LiveSong;
  displayBlocks: ChordProBlock[];
  preset: PrepViewPreset;
  showTranspose: boolean;
  targetKey: string;
  displayMode: ChordDisplayMode;
  sections: SectionNavItem[];
  notesByIndex: Map<number, string>;
  textSize: LiveTextSize;
  setlistNotes: string | null;
  hasNextSong: boolean;
  hints: { team_role_id: string | null; title: string; note: string | null }[];
}

/** Основной блок содержимого live-экрана: текст/аккорды/структура + подсказки по ролям. */
export function LiveSongBody({
  song,
  displayBlocks,
  preset,
  showTranspose,
  targetKey,
  displayMode,
  sections,
  notesByIndex,
  textSize,
  setlistNotes,
  hasNextSong,
  hints,
}: LiveSongBodyProps) {
  return (
    <>
      {setlistNotes && (
        <p className="mb-5 rounded-2xl border border-stageLine bg-white/5 px-4 py-3 text-[14px] text-stageDim">
          {setlistNotes}
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        {showTranspose && (
          <span className="rounded-lg bg-white/10 px-3 py-1 font-mono text-[17px] font-bold text-chord">
            {displayMode === "nashville" ? "Nashville" : targetKey}
          </span>
        )}
        {song.bpm && (
          <span className="font-mono text-[13px] uppercase tracking-[0.14em] text-stageDim">
            {song.bpm} BPM
          </span>
        )}
      </div>

      {!song.content ? (
        <ScreenEmpty title="Нет текста" description="ChordPro для этой песни не найден." />
      ) : preset === "structure" ? (
        <StructureView sections={sections} notesByIndex={notesByIndex} resetKey={song.song_id} />
      ) : (
        <ChordProWithSectionNotes
          blocks={displayBlocks}
          sectionNotes={song.section_notes ?? []}
          readOnly
          variant="stage"
          textSize={textSize}
        />
      )}

      {hints.length > 0 && (
        <div className="mt-7 space-y-3">
          {hints.map((hint) => (
            <div
              key={`${hint.team_role_id}-${hint.title}`}
              className="rounded-3xl border border-glow/30 bg-glow/10 p-4"
            >
              <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-glow">{hint.title}</p>
              {hint.note && (
                <p className="mt-2 text-[15px] leading-relaxed text-stageText/90">{hint.note}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {song.item_notes && (
        <p className="mt-5 rounded-2xl bg-white/5 p-3 text-[14px] text-stageDim">{song.item_notes}</p>
      )}

      {song.transition && hasNextSong && (
        <p className="mt-3 text-[13px] text-stageDim">Переход к следующей: {song.transition}</p>
      )}
    </>
  );
}
