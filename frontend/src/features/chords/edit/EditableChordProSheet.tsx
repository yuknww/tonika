import type { KeyboardEvent, PointerEventHandler } from "react";

import type { ChordProBlock } from "@/features/chords/types";
import { hasLiteralOpenBracket } from "@/features/chords/edit/serializeLine";
import { EditableChordLine } from "@/features/chords/edit/EditableChordLine";
import { LineTextField, type LineTextKind } from "@/features/chords/edit/LineTextField";

interface EditableChordProSheetProps {
  blocks: ChordProBlock[];
  selectedLine: number | null;
  selectedChordIndex: number | null;
  draggingLine: number | null;
  draggingChordIndex: number | null;
  /** Строка и смещение маркера вставки, если он поставлен. */
  caretLine: number | null;
  caretAt: number | null;
  /** Строка, у которой сейчас открыто поле правки слов. */
  editingLine: number | null;
  onKeyDown: (lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => void;
  onFocusLine: (lineIndex: number) => void;
  onTapText: (lineIndex: number, at: number, event: React.MouseEvent) => void;
  onTapChord: (lineIndex: number, chordIndex: number) => void;
  onChordPointerDown: (lineIndex: number, chordIndex: number, chord: string) => PointerEventHandler;
  onEditLine: (lineIndex: number) => void;
  onCommitText: (lineIndex: number, kind: LineTextKind, value: string) => boolean;
  onCancelText: () => void;
}

const sectionClass =
  "mb-1.5 block rounded-lg px-1 text-left font-mono text-[11px] uppercase tracking-[0.22em] text-emberStrong transition hover:bg-emberSoft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

/**
 * Лист песни в режиме правки.
 *
 * Индекс блока и есть индекс строки в исходнике: `classifyLine` отдаёт ровно один блок
 * на строку. Инвариант закреплён тестом в `parseChordPro.test.ts` — на нём стоит вся
 * построчная правка.
 */
export function EditableChordProSheet({
  blocks,
  selectedLine,
  selectedChordIndex,
  draggingLine,
  draggingChordIndex,
  caretLine,
  caretAt,
  editingLine,
  onTapText,
  onTapChord,
  onChordPointerDown,
  onKeyDown,
  onFocusLine,
  onEditLine,
  onCommitText,
  onCancelText,
}: EditableChordProSheetProps) {
  const field = (lineIndex: number, kind: LineTextKind, initial: string) => (
    <LineTextField
      key={`edit-${lineIndex}`}
      lineIndex={lineIndex}
      kind={kind}
      initial={initial}
      onCommit={onCommitText}
      onCancel={onCancelText}
    />
  );

  return (
    <div>
      {blocks.map((block, lineIndex) => {
        if (block.type === "blank") {
          return <div key={lineIndex} className="h-3" aria-hidden />;
        }

        if (block.type === "directive") {
          return (
            <p key={lineIndex} className="py-0.5 font-mono text-[11px] text-muted">
              {block.value ? `{${block.name}: ${block.value}}` : `{${block.name}}`}
            </p>
          );
        }

        if (block.type === "section") {
          if (editingLine === lineIndex) return field(lineIndex, "section", block.title);
          return (
            <button
              key={lineIndex}
              type="button"
              onClick={() => onEditLine(lineIndex)}
              aria-label={`Секция «${block.title}». Переименовать`}
              className={`${sectionClass} ${lineIndex > 0 ? "mt-5" : ""}`}
            >
              {block.title}
            </button>
          );
        }

        if (editingLine === lineIndex) return field(lineIndex, "lyric", block.text);

        // Незакрытая скобка: вставка аккорда рядом склеила бы две скобки в одну,
        // поэтому аккорды тут не ставим. Слова при этом править можно — так строка
        // чинится на месте, а не отправляет человека в сырой ChordPro.
        if (hasLiteralOpenBracket(block.text)) {
          return (
            <p
              key={lineIndex}
              className="my-1 rounded-xl border border-dashed border-line bg-paper px-3 py-2 font-mono text-[12px] text-muted"
            >
              {block.text}{" "}
              <button
                type="button"
                onClick={() => onEditLine(lineIndex)}
                className="font-sans font-semibold text-emberStrong underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
              >
                — незакрытая скобка, поправить слова
              </button>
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
