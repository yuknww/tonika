import { memo, useCallback, useRef } from "react";

import { caretHitFromPoint, SLOT_ROLE } from "@/features/chords/edit/caretTarget";
import { LineTextInput, type LineTextHandle } from "@/features/chords/edit/LineTextInput";

interface EditableSectionLineProps {
  lineIndex: number;
  title: string;
  /** Первая строка песни не отбивается сверху — над ней ничего нет. */
  first: boolean;
  /** Маркер редактора в этой строке — смещение считается в названии. */
  caretAt: number | null;
  editingText: boolean;
  onTapText: (lineIndex: number, at: number) => void;
  onTypeTitle: (lineIndex: number, title: string, caretAt: number) => boolean;
  onLeaveText: () => void;
}

const titleClass =
  "inline-flex min-h-11 items-center whitespace-pre rounded-lg px-1 text-left font-mono text-[11px] uppercase tracking-[0.22em] text-emberStrong transition hover:bg-emberSoft";

/**
 * Заголовок секции в режиме правки.
 *
 * В режиме «Слова» заголовок правится тапом и набором. В режиме «Аккорды»
 * поле ввода не монтируется и заголовок не открывает клавиатуру.
 *
 * Смещение каретки здесь — позиция в **названии**, а не в строке `# Название`.
 */
export const EditableSectionLine = memo(function EditableSectionLine({
  lineIndex,
  title,
  first,
  caretAt,
  editingText,
  onTapText,
  onTypeTitle,
  onLeaveText,
}: EditableSectionLineProps) {
  const field = useRef<LineTextHandle>(null);

  const focusAt = useCallback(
    (at: number) => {
      field.current?.focusAt(at);
      onTapText(lineIndex, at);
    },
    [lineIndex, onTapText],
  );

  const handleType = useCallback(
    (value: string, at: number) => onTypeTitle(lineIndex, value, at),
    [lineIndex, onTypeTitle],
  );
  // Каретку внутри поля двигает сам браузер — здесь только сообщаем редактору,
  // куда она уехала. Повторный `focusAt` дёргал бы выделение под пальцем.
  const handleCaret = useCallback(
    (at: number) => onTapText(lineIndex, at),
    [lineIndex, onTapText],
  );

  return (
    <div
      role="group"
      data-chord-line={lineIndex}
      aria-roledescription="заголовок секции"
      aria-label={`Строка ${lineIndex + 1}`}
      className={`relative mb-1.5 ${first ? "" : "mt-5"}`}
    >
      {editingText && <LineTextInput
        ref={field}
        text={title}
        caretAt={caretAt}
        label={`Название секции, строка ${lineIndex + 1}`}
        onType={handleType}
        onCaret={handleCaret}
        onLeave={onLeaveText}
      />}
      <button
        type="button"
        tabIndex={-1}
        data-chord-role={SLOT_ROLE}
        data-line={lineIndex}
        data-at={0}
        aria-label={`Секция «${title}». Переименовать`}
        disabled={!editingText}
        onClick={(event) => {
          const hit = event.detail === 0 ? null : caretHitFromPoint(event.clientX, event.clientY);
          focusAt(hit && hit.lineIndex === lineIndex ? hit.at : title.length);
        }}
        className={titleClass}
      >
        <span aria-hidden>{title}</span>
      </button>
    </div>
  );
});
