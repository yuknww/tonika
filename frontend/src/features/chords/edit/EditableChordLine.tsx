import {
  memo,
  useCallback,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEventHandler,
} from "react";

import { buildLineCells, type ChordRef, type LineCell } from "@/features/chords/chordWords";
import { chordLineTypography } from "@/features/chords/lineStyles";
import type { InlineChord } from "@/features/chords/types";
import {
  caretHitFromPoint,
  CHIP_ROLE,
  INTRO_SLOT_ROLE,
  SLOT_ROLE,
} from "@/features/chords/edit/caretTarget";
import { LineTextInput, type LineTextHandle } from "@/features/chords/edit/LineTextInput";

export interface EditableLineHandlers {
  /** Клавиатура открывается только в явно выбранном режиме правки слов. */
  editingText: boolean;
  /** Поставить маркер: индекс строки и точное смещение в её тексте. */
  onTapText: (lineIndex: number, at: number) => void;
  onTapChord: (lineIndex: number, chordIndex: number) => void;
  onChordPointerDown: (lineIndex: number, chordIndex: number, chord: string) => PointerEventHandler;
  onKeyDown: (lineIndex: number, event: KeyboardEvent<HTMLDivElement>) => void;
  /** Набрали символ: новый текст строки и позиция каретки; вернёт, приняли ли правку. */
  onTypeText: (lineIndex: number, text: string, caretAt: number) => boolean;
  onLeaveText: () => void;
}

interface EditableChordLineProps extends EditableLineHandlers {
  lineIndex: number;
  chords: InlineChord[];
  text: string;
  /** Индекс выбранного аккорда в этой строке, если выбран именно здесь. */
  selectedChordIndex: number | null;
  /** Индекс перетаскиваемого аккорда — его чип гаснет и не мешает хит-тесту. */
  draggingChordIndex: number | null;
  /** Смещение маркера, если он в этой строке. */
  caretAt: number | null;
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
  editingText,
  onTapText,
  onTapChord,
  onChordPointerDown,
  onKeyDown,
  onTypeText,
  onLeaveText,
}: EditableChordLineProps) {
  const style = chordLineTypography("day", "md", true);

  // Пустая строка получает слот-заполнитель: без текстового узла в неё не встаёт
  // ни каретка, ни палец, а компонент обязан остаться тем же — иначе первая
  // набранная буква размонтировала бы поле вместе с клавиатурой.
  const empty = text === "" && chords.length === 0;
  const words = useMemo(() => {
    const cells = buildLineCells(text, chords);
    return cells.length > 0 ? cells : [[{ at: 0, text: "\u00A0", chords: [] }]];
  }, [text, chords]);

  // Пустая строка — это отступ между блоками, и полноразмерной тач-целью она
  // растаскивала бы песню на экране. Разворачивается только под кареткой: ровно
  // тогда, когда в неё собираются печатать.
  const slotHeight = !empty ? "min-h-11" : caretAt !== null ? "min-h-11" : "min-h-3";
  const field = useRef<LineTextHandle>(null);

  // В режиме аккордов тап выбирает слог без фокуса поля. В режиме слов фокус
  // ставим внутри жеста: на iOS отложенный focus может не открыть клавиатуру.
  const handleTapText = useCallback(
    (at: number) => {
      if (editingText) field.current?.focusAt(at);
      onTapText(lineIndex, at);
    },
    [editingText, lineIndex, onTapText],
  );

  const handleType = useCallback(
    (value: string, at: number) => onTypeText(lineIndex, value, at),
    [lineIndex, onTypeText],
  );
  const handleCaret = useCallback(
    (at: number) => {
      if (at !== caretAt) onTapText(lineIndex, at);
    },
    [caretAt, lineIndex, onTapText],
  );

  const keyboard = {
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => onKeyDown(lineIndex, event),
  };

  const chip = (ref: ChordRef, cell: LineCell) => {
    const anchor = cell.text.trim() || "конец строки";
    const selected = selectedChordIndex === ref.index;

    return (
      <button
        key={`${ref.index}-${ref.chord}`}
        type="button"
        data-chord-role={CHIP_ROLE}
        data-line={lineIndex}
        data-at={ref.at}
        aria-pressed={selected}
        aria-label={`Аккорд ${ref.chord} на «${anchor}». Изменить`}
        // Чип — табостановка, и выделение обязано идти за фокусом: иначе после `Tab`
        // стрелки и `Delete` молчали бы, потому что работают только по выбранному аккорду.
        onFocus={() => onTapChord(lineIndex, ref.index)}
        onClick={() => onTapChord(lineIndex, ref.index)}
        onPointerDown={onChordPointerDown(lineIndex, ref.index, ref.chord)}
        // Тач-цель расширена псевдоэлементом вверх и по бокам: сам чип ~18px, а в
        // межстрочье вверх есть запас, вниз — нет, там начинается слот со словом.
        className={`${style.chordFont} ${style.chordSize} relative rounded-lg border px-1.5 py-0.5 leading-tight transition before:absolute before:-inset-x-1 before:-top-1.5 before:bottom-0 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${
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
  // её на отдельные блоки, поэтому это просто ряд чипов. Печатать тут нечего —
  // `at` в такой строке номер слота, а не смещение в тексте, поля ввода нет.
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
        className="flex flex-wrap gap-x-2.5 gap-y-1 rounded-xl py-1"
      >
        {ordered.map((ref, slot) => (
          <span
            key={`${ref.index}-${slot}`}
            data-chord-role={INTRO_SLOT_ROLE}
            data-line={lineIndex}
            data-slot={slot}
            data-at={ref.at}
          >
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
      data-chord-line={lineIndex}
      aria-roledescription="строка с аккордами"
      aria-label={`Строка ${lineIndex + 1}`}
      className={`relative ${style.gap} rounded-xl`}
    >
      {editingText && <LineTextInput
        ref={field}
        text={text}
        caretAt={caretAt}
        label={`Слова строки ${lineIndex + 1}`}
        onType={handleType}
        onCaret={handleCaret}
        onLeave={onLeaveText}
      />}
      <div className="flex select-none flex-wrap items-start">
        {words.map((cells, wordIndex) => (
          <span key={wordIndex} className="inline-flex min-w-0 max-w-full flex-wrap">
            {cells.map((cell) => (
              <span key={cell.at} className="relative inline-flex min-w-0 max-w-full flex-col">
                {!empty && (
                  <span
                    // min-h-6, а не min-h-5: чип с расширенной тач-целью выше 20px, и ячейки
                    // без аккорда оказывались ниже соседних — текст в строке шёл рваной
                    // базовой линией. Высота ряда одинакова независимо от наличия аккорда.
                    className={`flex min-h-6 items-end gap-0.5 ${cell.chords.length > 0 ? "pe-2" : ""}`}
                  >
                    {cell.chords.map((ref) => chip(ref, cell))}
                  </span>
                )}
                {cell.text !== "" && (
                  <SlotButton
                    lineIndex={lineIndex}
                    cell={cell}
                    textClass={style.textClass}
                    heightClass={slotHeight}
                    onTap={handleTapText}
                  />
                )}
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
});

interface SlotButtonProps {
  lineIndex: number;
  cell: LineCell;
  textClass: string;
  heightClass: string;
  onTap: (at: number) => void;
}

/**
 * Слог как цель тапа.
 *
 * Ячейки начинаются только на границах слов, а палец целится в букву, поэтому точное
 * смещение берём у браузера: своё измерение по ширине символов на пропорциональном
 * шрифте врало бы. Клик с клавиатуры (`detail === 0`) координат не имеет — там
 * остаётся смещение ячейки.
 */
function SlotButton({ lineIndex, cell, textClass, heightClass, onTap }: SlotButtonProps) {
  return (
    <button
      type="button"
      tabIndex={-1}
      data-chord-role={SLOT_ROLE}
      data-line={lineIndex}
      data-at={cell.at}
      aria-label={`Поставить аккорд перед «${cell.text.trim() || "пробел"}»`}
      onClick={(event) => {
        let at = cell.at;
        if (event.detail !== 0) {
          const hit = caretHitFromPoint(event.clientX, event.clientY);
          if (hit && hit.lineIndex === lineIndex) at = hit.at;
        }
        onTap(at);
      }}
      className={`inline-flex min-w-0 max-w-full ${heightClass} items-center whitespace-pre-wrap rounded text-left ${textClass}`}
    >
      <span aria-hidden className="min-w-0 [overflow-wrap:anywhere]">{cell.text}</span>
    </button>
  );
}
