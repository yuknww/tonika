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
  onTapText: (lineIndex: number, at: number) => void;
  onTypeTitle: (lineIndex: number, title: string, caretAt: number) => boolean;
  onLeaveText: () => void;
}

const titleClass =
  "inline-flex min-h-11 items-center whitespace-pre rounded-lg px-1 text-left font-mono text-[11px] uppercase tracking-[0.22em] text-emberStrong transition hover:bg-emberSoft";

/**
 * Заголовок секции в режиме правки.
 *
 * Раньше это была кнопка, открывавшая отдельное поле: чтобы переименовать «Куплет»,
 * надо было сначала нажать. Теперь заголовок правится так же, как слова песни —
 * тапом и набором, — и держит тот же контракт слота (`data-chord-role`, двухуровневая
 * разметка `<button><span>`), по которому редактор считает место каретки.
 *
 * Смещение каретки здесь — позиция в **названии**, а не в строке `# Название`.
 */
export const EditableSectionLine = memo(function EditableSectionLine({
  lineIndex,
  title,
  first,
  caretAt,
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
      <LineTextInput
        ref={field}
        text={title}
        caretAt={caretAt}
        label={`Название секции, строка ${lineIndex + 1}`}
        onType={handleType}
        onCaret={handleCaret}
        onLeave={onLeaveText}
      />
      <button
        type="button"
        tabIndex={-1}
        data-chord-role={SLOT_ROLE}
        data-line={lineIndex}
        data-at={0}
        aria-label={`Секция «${title}». Переименовать`}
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
