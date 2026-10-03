import { useEffect, useId, useRef, useState } from "react";

import { applyQuality, CHORD_QUALITIES, isValidChord } from "@/features/chords/edit/chordTokens";
import { buildChordPalette, chromaticRoots } from "@/features/chords/edit/palette";

interface ChordPaletteBarProps {
  versionKey: string;
  content: string;
  selectedChord: string | null;
  onPick: (chord: string) => void;
  above: boolean;
}

const chipClass = "grid min-h-11 min-w-11 shrink-0 place-items-center rounded-2xl border border-line bg-card px-2 font-mono text-[14px] font-bold text-emberStrong transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";
const actionClass = "inline-flex min-h-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/** Частые аккорды в одном ряду; остальные ноты и ручное имя открываются отдельно. */
export function ChordPaletteBar({ versionKey, content, selectedChord, onPick, above }: ChordPaletteBarProps) {
  const groups = buildChordPalette(versionKey, content);
  const chords = [...new Set(groups.flatMap((group) => group.chords.map((item) => item.chord)))];
  const [expanded, setExpanded] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const errorId = useId();

  useEffect(() => {
    if (!expanded) return;
    const onOutside = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) setExpanded(false);
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [expanded]);

  const submitManual = () => {
    const token = manual.trim();
    if (!isValidChord(token)) {
      setError("Введите аккорд: G, F#m7, C/E…");
      fieldRef.current?.focus();
      return;
    }
    onPick(token);
    setManual("");
    setError(null);
    setExpanded(false);
    fieldRef.current?.blur();
  };
  const chip = (chord: string) => (
    <button key={chord} type="button" aria-label={`Аккорд ${chord}`} aria-pressed={selectedChord === chord}
      onPointerDown={(event) => event.preventDefault()} onClick={() => onPick(chord)} className={`${chipClass} ${selectedChord === chord ? "border-ember bg-emberSoft" : ""}`}>{chord}</button>
  );

  return (
    <div ref={panelRef} className="relative min-w-0">
      <div className="flex min-w-0 gap-1.5">
        <div aria-label="Частые аккорды" className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto overscroll-x-contain">
          {chords.map(chip)}
        </div>
        <button type="button" aria-expanded={expanded} aria-controls={panelId}
          onPointerDown={(event) => event.preventDefault()} onClick={() => setExpanded((open) => !open)} className={actionClass}>
          {expanded ? "Закрыть" : "Другие"}
        </button>
      </div>
      {expanded && (
        <div id={panelId} aria-label="Дополнительные аккорды" role="group"
          className={`absolute inset-x-0 ${above ? "bottom-[calc(100%+0.5rem)]" : "top-[calc(100%+0.5rem)]"} z-10 max-h-[45dvh] space-y-3 overflow-y-auto rounded-2xl border border-line bg-card p-3 shadow-warmLg`}
          onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setExpanded(false); } }}>
          <div className="flex flex-wrap gap-1.5">{chromaticRoots(versionKey).map((item) => chip(item.chord))}</div>
          {selectedChord && <div className="flex flex-wrap gap-1.5">{CHORD_QUALITIES.map((quality) => chip(applyQuality(selectedChord, quality.id)))}</div>}
          <label className="block min-w-0">
            <span className="text-[12px] font-semibold text-ink">Свой аккорд</span>
            <div className="mt-1.5 flex gap-2">
              <input ref={fieldRef} value={manual} onChange={(event) => { setManual(event.target.value); setError(null); }}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); submitManual(); } }}
                placeholder="F#m7 или C/E" aria-label="Имя аккорда" aria-describedby={error ? errorId : undefined}
                autoCapitalize="off" autoComplete="off" spellCheck={false}
                className="block min-h-11 w-full min-w-0 rounded-2xl border border-line bg-paper px-3 font-mono text-[16px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft" />
              <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={submitManual} className={`${actionClass} border-ember bg-emberSoft text-emberStrong`}>Поставить</button>
            </div>
          </label>
          {error && <p id={errorId} className="text-[12px] text-claret">{error}</p>}
        </div>
      )}
    </div>
  );
}
