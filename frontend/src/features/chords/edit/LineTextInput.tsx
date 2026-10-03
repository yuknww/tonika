import { forwardRef, useImperativeHandle } from "react";

import { useLineTextInput } from "@/features/chords/edit/useLineTextInput";

interface LineTextInputProps {
  /** Текст строки из контента — источник правды, пока поле не в фокусе. */
  text: string;
  /** Маркер редактора в этой строке, либо `null`. */
  caretAt: number | null;
  label: string;
  onType: (text: string, caretAt: number) => boolean;
  onCaret: (caretAt: number) => void;
  onLeave: () => void;
}

/** Что умеет поле снаружи: увести в него каретку на нужную букву. */
export interface LineTextHandle {
  focusAt: (at: number) => void;
}

/**
 * Прозрачное поле поверх строки песни, только в режиме «Слова».
 *
 * `opacity-0` вместо `sr-only` и «за экраном»: поле остаётся на своём месте в потоке,
 * поэтому браузер сам подматывает строку из-под экранной клавиатуры, а подсказки
 * автозамены всплывают над нужным словом. Указатель оно не ловит — тапы достаются
 * слогам под ним, и точное смещение по-прежнему считает браузер.
 *
 * Кегль 16px обязателен: на меньшем Safari на iOS зумит страницу при фокусе, хотя
 * самого поля не видно.
 */
export const LineTextInput = forwardRef<LineTextHandle, LineTextInputProps>(
  function LineTextInput({ text, caretAt, label, onType, onCaret, onLeave }, handle) {
    const input = useLineTextInput({ text, caretAt, onType, onCaret, onLeave });

    useImperativeHandle(handle, () => ({ focusAt: input.focusAt }), [input.focusAt]);

    return (
      <input
        ref={input.ref}
        defaultValue={text}
        aria-label={label}
        autoComplete="off"
        autoCapitalize="sentences"
        spellCheck={false}
        onInput={input.onInput}
        onSelect={input.onSelect}
        onKeyDown={input.onKeyDown}
        className="pointer-events-none absolute inset-0 z-[1] w-full rounded-xl border-0 bg-transparent p-0 text-[16px] text-transparent caret-transparent opacity-0 outline-none"
      />
    );
  },
);
