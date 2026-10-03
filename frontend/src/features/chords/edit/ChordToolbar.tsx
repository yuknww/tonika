import type { ReactNode } from "react";

import { AddPartMenu, type AddPartChoice } from "@/features/chords/edit/AddPartMenu";
import { ChordPaletteBar } from "@/features/chords/edit/ChordPaletteBar";

interface ChordToolbarProps {
  versionKey: string;
  content: string;
  hasChord: boolean;
  selectedChord: string | null;
  hasCaret: boolean;
  canUndo: boolean;
  announce: string | null;
  afterLine: number | null;
  editingText: boolean;
  above: boolean;
  onNudge: (delta: 1 | -1) => void;
  onRemove: () => void;
  onUndo: () => void;
  onPick: (chord: string) => void;
  onAddPart: (choice: AddPartChoice) => void;
}

const button = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-2xl border border-line bg-card px-3 text-[13px] font-semibold text-ink transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/** Компактная панель: один ряд действий и один ряд аккордов, дополнительные ноты по запросу. */
export function ChordToolbar({
  versionKey, content, hasChord, selectedChord, canUndo, announce, afterLine,
  editingText, above, onNudge, onRemove, onUndo, onPick, onAddPart,
}: ChordToolbarProps) {
  return (
    <div className="relative min-w-0 space-y-2 rounded-2xl bg-paper2">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" onPointerDown={(event) => event.preventDefault()}>
          {hasChord && <>
            <Action label="‹" title="Сдвинуть аккорд на символ влево" onClick={() => onNudge(-1)} />
            <Action label="›" title="Сдвинуть аккорд на символ вправо" onClick={() => onNudge(1)} />
            <Action label="×" title="Удалить выбранный аккорд" onClick={onRemove} />
          </>}
          <Action label="↶" title="Отменить последнее изменение" disabled={!canUndo} onClick={onUndo} />
        </div>
        <AddPartMenu afterLine={afterLine} canAddChord={false} onPick={onAddPart} above={above} />
      </div>
      <p role="status" aria-live="polite" className="sr-only">{announce ?? (hasChord ? "Заменить выбранный аккорд" : "Выберите место в строке")}</p>
      {!editingText && <ChordPaletteBar versionKey={versionKey} content={content} selectedChord={selectedChord} onPick={onPick} above={above} />}
    </div>
  );
}

function Action({ label, title, disabled, onClick }: { label: ReactNode; title: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" aria-label={title} disabled={disabled} onClick={onClick} className={button}>{label}</button>;
}
