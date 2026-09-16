import { useEffect, useRef, useState } from "react";

export type LineTextKind = "lyric" | "section";

interface LineTextFieldProps {
  lineIndex: number;
  kind: LineTextKind;
  initial: string;
  /** Отдаёт значение наверх и говорит, приняли ли его: при отказе поле остаётся открытым. */
  onCommit: (lineIndex: number, kind: LineTextKind, value: string) => boolean;
  onCancel: () => void;
}

const LABEL: Record<LineTextKind, string> = {
  lyric: "Слова строки",
  section: "Название секции",
};

/**
 * Поле правки слов строки или названия секции.
 *
 * Отдельный компонент, а не режим `EditableChordLine`: пока поле открыто, строка не
 * должна ни принимать аккорды, ни оставаться составным виджетом с своей клавиатурой.
 *
 * Сохранение по уходу фокуса, а не отмена: набранную правку потерять обиднее, чем
 * применить лишнюю, тем более что отмена в редакторе есть. Если правку отвергли —
 * поле остаётся открытым с текстом пользователя, а причина уходит в `aria-live`.
 */
export function LineTextField({ lineIndex, kind, initial, onCommit, onCancel }: LineTextFieldProps) {
  const [draft, setDraft] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);
  const settled = useRef(false);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    // Курсор в конец: правят обычно опечатку, а не всю строку заново.
    input.setSelectionRange(input.value.length, input.value.length);
  }, []);

  const commit = () => {
    if (settled.current) return;
    if (draft === initial) {
      settled.current = true;
      onCancel();
      return;
    }
    settled.current = onCommit(lineIndex, kind, draft);
  };

  const cancel = () => {
    settled.current = true;
    onCancel();
  };

  return (
    <div className="my-1">
      <label className="block">
        <span className="sr-only">{LABEL[kind]}</span>
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              cancel();
            }
          }}
          autoComplete="off"
          className="block w-full min-w-0 max-w-full rounded-xl border border-ember bg-card px-2.5 py-2 text-[1.05rem] leading-[1.35] text-ink outline-none ring-2 ring-emberSoft"
        />
      </label>
      <p className="mt-0.5 text-[11px] text-muted">Enter — сохранить, Esc — отменить</p>
    </div>
  );
}
