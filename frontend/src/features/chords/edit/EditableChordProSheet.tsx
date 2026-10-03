import type { ChordProBlock } from "@/features/chords/types";
import {
  EditableChordLine,
  type EditableLineHandlers,
} from "@/features/chords/edit/EditableChordLine";
import { EditableSectionLine } from "@/features/chords/edit/EditableSectionLine";

interface EditableChordProSheetProps extends EditableLineHandlers {
  blocks: ChordProBlock[];
  selectedLine: number | null;
  selectedChordIndex: number | null;
  draggingLine: number | null;
  draggingChordIndex: number | null;
  /** Строка и смещение маркера вставки, если он поставлен. */
  caretLine: number | null;
  caretAt: number | null;
  /** Набрали название секции: смещение считается в названии, а не в строке `# X`. */
  onTypeTitle: (lineIndex: number, title: string, caretAt: number) => boolean;
}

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
  editingText,
  onTapText,
  onTapChord,
  onChordPointerDown,
  onKeyDown,
  onTypeText,
  onTypeTitle,
  onLeaveText,
}: EditableChordProSheetProps) {
  return (
    <div>
      {blocks.map((block, lineIndex) => {
        if (block.type === "directive") {
          return (
            <p key={lineIndex} className="py-0.5 font-mono text-[11px] text-muted">
              {block.value ? `{${block.name}: ${block.value}}` : `{${block.name}}`}
            </p>
          );
        }

        if (block.type === "section") {
          return (
            <EditableSectionLine
              key={lineIndex}
              lineIndex={lineIndex}
              title={block.title}
              first={lineIndex === 0}
              caretAt={caretLine === lineIndex ? caretAt : null}
              editingText={editingText}
              onTapText={onTapText}
              onTypeTitle={onTypeTitle}
              onLeaveText={onLeaveText}
            />
          );
        }

        // Строка с незакрытой скобкой рисуется как обычная: аккорды в неё не ставятся
        // (`insertChord` отказывает), зато лишнюю скобку можно стереть прямо здесь.
        // Про саму скобку человеку говорит плашка замечаний под редактором.
        //
        // Пустая строка рисуется тем же компонентом, что и строка со словами: иначе
        // первая набранная буква сменила бы компонент, поле размонтировалось, и
        // клавиатура на телефоне закрывалась бы на каждой новой строке.
        return (
          <EditableChordLine
            key={lineIndex}
            lineIndex={lineIndex}
            chords={block.type === "lyric" ? block.chords : []}
            text={block.type === "lyric" ? block.text : ""}
            selectedChordIndex={selectedLine === lineIndex ? selectedChordIndex : null}
            draggingChordIndex={draggingLine === lineIndex ? draggingChordIndex : null}
            caretAt={caretLine === lineIndex ? caretAt : null}
            editingText={editingText}
            onTapText={onTapText}
            onTapChord={onTapChord}
            onChordPointerDown={onChordPointerDown}
            onKeyDown={onKeyDown}
            onTypeText={onTypeText}
            onLeaveText={onLeaveText}
          />
        );
      })}
    </div>
  );
}
