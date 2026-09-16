import type { KeyboardEvent, PointerEventHandler } from "react";

import type { ChordProBlock } from "@/features/chords/types";
import { hasLiteralOpenBracket } from "@/features/chords/edit/serializeLine";
import { EditableChordLine } from "@/features/chords/edit/EditableChordLine";

interface EditableChordProSheetProps {
  blocks: ChordProBlock[];
  selectedLine: number | null;
  selectedChordIndex: number | null;
  draggingLine: number | null;
  draggingChordIndex: number | null;
  /** Строка и смещение маркера вставки, если он поставлен. */
  caretLine: number | null;
  caretAt: number | null;
  onKeyDown: (lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => void;
  onFocusLine: (lineIndex: number) => void;
  onTapText: (lineIndex: number, at: number, event: React.MouseEvent) => void;
  onTapChord: (lineIndex: number, chordIndex: number) => void;
  onChordPointerDown: (lineIndex: number, chordIndex: number, chord: string) => PointerEventHandler;
}

/**
 * Лист песни в режиме правки.
 *
 * Индекс блока и есть индекс строки в исходнике: каждая ветка цикла в `parseChordPro`
 * делает ровно один `push`. Инвариант закреплён тестом в `parseChordPro.test.ts` —
 * на нём стоит вся построчная правка.
 */
export function EditableChordProSheet({
  blocks,
  selectedLine,
  selectedChordIndex,
  draggingLine,
  draggingChordIndex,
  caretLine,
  caretAt,
  onTapText,
  onTapChord,
  onChordPointerDown,
  onKeyDown,
  onFocusLine,
}: EditableChordProSheetProps) {
  return (
    <div>
      {blocks.map((block, lineIndex) => {
        if (block.type === "blank") {
          return <div key={lineIndex} className="h-3" aria-hidden />;
        }

        if (block.type === "directive") {
          return (
            <p key={lineIndex} className="py-0.5 font-mono text-[11px] text-muted">
              {`{${block.name}: ${block.value}}`}
            </p>
          );
        }

        if (block.type === "section") {
          return (
            <p
              key={lineIndex}
              className={`mb-1.5 font-mono text-[11px] uppercase tracking-[0.22em] text-emberStrong ${
                lineIndex > 0 ? "mt-5" : ""
              }`}
            >
              {block.title}
            </p>
          );
        }

        // Незакрытая скобка: вставка аккорда рядом склеила бы две скобки в одну,
        // поэтому такую строку правим только в сыром ChordPro.
        if (hasLiteralOpenBracket(block.text)) {
          return (
            <p
              key={lineIndex}
              className="my-1 rounded-xl border border-dashed border-line bg-paper px-3 py-2 font-mono text-[12px] text-muted"
            >
              {block.text} — незакрытая скобка, правьте во вкладке «ChordPro»
            </p>
          );
        }

        return (
          <EditableChordLine
            key={lineIndex}
            lineIndex={lineIndex}
            chords={block.chords}
            text={block.text}
            selectedChordIndex={selectedLine === lineIndex ? selectedChordIndex : null}
            draggingChordIndex={draggingLine === lineIndex ? draggingChordIndex : null}
            caretAt={caretLine === lineIndex ? caretAt : null}
            onTapText={onTapText}
            onTapChord={onTapChord}
            onChordPointerDown={onChordPointerDown}
            onKeyDown={onKeyDown}
            onFocusLine={onFocusLine}
          />
        );
      })}
    </div>
  );
}
