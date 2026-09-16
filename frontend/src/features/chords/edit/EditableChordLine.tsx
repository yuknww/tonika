import { memo, useMemo, type KeyboardEvent, type PointerEventHandler } from "react";

import { buildLineCells, type ChordRef, type LineCell } from "@/features/chords/chordWords";
import { chordLineTypography } from "@/features/chords/lineStyles";
import type { InlineChord } from "@/features/chords/types";
import { CHIP_ROLE, INTRO_SLOT_ROLE, SLOT_ROLE } from "@/features/chords/edit/caretTarget";

/** Идентификаторы для `aria-activedescendant`: контейнер владеет клавиатурой. */
export function slotDomId(lineIndex: number, at: number): string {
  return `chord-slot-${lineIndex}-${at}`;
}

export function chipDomId(lineIndex: number, chordIndex: number): string {
  return `chord-chip-${lineIndex}-${chordIndex}`;
}

interface EditableChordLineProps {
  lineIndex: number;
  chords: InlineChord[];
  text: string;
  /** Индекс выбранного аккорда в этой строке, если выбран именно здесь. */
  selectedChordIndex: number | null;
  /** Индекс перетаскиваемого аккорда — его чип гаснет и не мешает хит-тесту. */
  draggingChordIndex: number | null;
  /** Смещение маркера вставки, если он в этой строке — для aria-activedescendant. */
  caretAt: number | null;
  onKeyDown: (lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => void;
  onFocusLine: (lineIndex: number) => void;
  onTapText: (lineIndex: number, at: number, event: React.MouseEvent) => void;
  onTapChord: (lineIndex: number, chordIndex: number) => void;
  onChordPointerDown: (lineIndex: number, chordIndex: number, chord: string) => PointerEventHandler;
}

/**
 * Строка с аккордами в режиме правки.
 *
 * Сиблинг `ChordLine`, а не пропс к нему, по двум причинам. Первая: деревья доступности
 * обязаны различаться — в режиме чтения раскладка спрятана под `aria-hidden`, а
 * интерактивные элементы внутри `aria-hidden` скринридеру недоступны и дают нарушение
 * «hidden focusable». Вторая: `ChordLine` на горячем пути live mode, и одна протёкшая
 * `touch-action: none` означает, что музыкант не пролистает песню на служении.
 *
 * Расхождение гасится там, где важно: общие `buildLineCells` (нарезка) и
 * `chordLineTypography` (кегли и отступы).
 */
export const EditableChordLine = memo(function EditableChordLine({
  lineIndex,
  chords,
  text,
  selectedChordIndex,
  draggingChordIndex,
  caretAt,
  onTapText,
  onTapChord,
  onChordPointerDown,
  onKeyDown,
  onFocusLine,
}: EditableChordLineProps) {
  const style = chordLineTypography("day", "md", true);

  const words = useMemo(() => buildLineCells(text, chords), [text, chords]);
  const twinId = `chord-line-${lineIndex}`;

  // Слоты существуют только на началах ячеек, а точный тап даёт смещение внутри слова.
  // Ссылка на несуществующий id — нарушение `aria-valid-attr-value` и молчание
  // скринридера; о самом действии человеку и так сообщает `aria-live`.
  const caretSlotExists =
    caretAt !== null && words.some((word) => word.some((cell) => cell.at === caretAt && cell.text !== ""));

  const activeDescendant =
    selectedChordIndex !== null
      ? chipDomId(lineIndex, selectedChordIndex)
      : caretSlotExists && caretAt !== null
        ? slotDomId(lineIndex, caretAt)
        : undefined;

  const keyboard = {
    tabIndex: 0,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => onKeyDown(lineIndex, event),
    onFocus: () => onFocusLine(lineIndex),
    "aria-activedescendant": activeDescendant,
  };

  const chip = (ref: ChordRef, cell: LineCell) => {
    const anchor = cell.text.trim() || "конец строки";
    const selected = selectedChordIndex === ref.index;

    return (
      <button
        key={`${ref.index}-${ref.chord}`}
        id={chipDomId(lineIndex, ref.index)}
        type="button"
        tabIndex={-1}
        data-chord-role={CHIP_ROLE}
        data-line={lineIndex}
        data-at={ref.at}
        aria-pressed={selected}
        aria-label={`Аккорд ${ref.chord} на «${anchor}». Изменить`}
        onClick={() => onTapChord(lineIndex, ref.index)}
        onPointerDown={onChordPointerDown(lineIndex, ref.index, ref.chord)}
        // Тач-цель расширена псевдоэлементом вверх и по бокам: сам чип ~18px, а в
        // межстрочье вверх есть запас, вниз — нет, там начинается слот со словом.
        className={`${style.chordFont} ${style.chordSize} relative rounded-lg border px-1.5 py-0.5 leading-tight transition before:absolute before:-inset-x-1 before:-top-1.5 before:bottom-0 before:content-[''] ${
          selected
            ? "touch-none cursor-grab border-ember bg-ember text-onAccent"
            : `border-transparent ${style.chordColor}`
        } ${draggingChordIndex === ref.index ? "pointer-events-none opacity-30" : ""}`}
      >
        {ref.chord}
      </button>
    );
  };

  // Строка без слов (проигрыш): 44-пиксельные слоты под каждый пробел рассыпали бы
  // её на отдельные блоки, поэтому это просто ряд чипов.
  if (!text.trim() && chords.length > 0) {
    const ordered = chords
      .map((chord, index) => ({ chord: chord.chord, at: chord.at, index }))
      .sort((a, b) => a.at - b.at || a.index - b.index);

    return (
      <div
        {...keyboard}
        role="group"
        aria-roledescription="проигрыш"
        aria-label={`Строка ${lineIndex + 1}: проигрыш`}
        className="flex flex-wrap gap-x-2.5 gap-y-1 rounded-xl py-1 outline-none focus-visible:ring-2 focus-visible:ring-ember"
      >
        {ordered.map((ref, slot) => (
          <span key={`${ref.index}-${slot}`} data-chord-role={INTRO_SLOT_ROLE} data-line={lineIndex} data-slot={slot} data-at={ref.at}>
            {chip({ chord: ref.chord, index: ref.index, at: ref.at }, { at: ref.at, text: "", chords: [] })}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div
      {...keyboard}
      role="group"
      aria-roledescription="строка с аккордами"
      aria-label={`Строка ${lineIndex + 1}`}
      aria-describedby={twinId}
      className={`${style.gap} rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ember`}
    >
      {/* Полный текст живёт один раз: в режиме просмотра скринридер читает прозу,
          а чипы называют своё слово. Сами текстовые спаны — только визуальные. */}
      <p id={twinId} className="sr-only">
        {text}
      </p>
      <div className="flex select-none flex-wrap items-start">
        {words.map((cells, wordIndex) => (
          <span key={wordIndex} className="inline-flex">
            {cells.map((cell) => (
              <span key={cell.at} className="relative inline-flex flex-col">
                <span
                  // min-h-6, а не min-h-5: чип с расширенной тач-целью выше 20px, и ячейки
                  // без аккорда оказывались ниже соседних — текст в строке шёл рваной
                  // базовой линией. Высота ряда одинакова независимо от наличия аккорда.
                  className={`flex min-h-6 items-end gap-0.5 ${cell.chords.length > 0 ? "pe-2" : ""}`}
                >
                  {cell.chords.map((ref) => chip(ref, cell))}
                </span>
                {cell.text !== "" && (
                  <button
                    id={slotDomId(lineIndex, cell.at)}
                    type="button"
                    tabIndex={-1}
                    data-chord-role={SLOT_ROLE}
                    data-line={lineIndex}
                    data-at={cell.at}
                    aria-label={`Поставить аккорд перед «${cell.text.trim() || "пробел"}»`}
                    onClick={(event) => onTapText(lineIndex, cell.at, event)}
                    className={`inline-flex min-h-11 items-center whitespace-pre rounded text-left ${style.textClass}`}
                  >
                    <span aria-hidden>{cell.text}</span>
                  </button>
                )}
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
});
