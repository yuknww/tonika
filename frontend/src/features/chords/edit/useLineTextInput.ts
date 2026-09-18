import { useCallback, useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";

interface UseLineTextInputOptions {
  /** Текст строки из контента — источник правды, пока поле не в фокусе. */
  text: string;
  /** Маркер редактора в этой строке, либо `null` — он в другой или его нет. */
  caretAt: number | null;
  /** Набрали символ: новое значение и позиция каретки. Возвращает, приняли ли правку. */
  onType: (text: string, caretAt: number) => boolean;
  /** Каретку подвинули стрелкой или мышью, текст не менялся. */
  onCaret: (caretAt: number) => void;
  /** Вышли из текста: `Esc` или уход фокуса. */
  onLeave: () => void;
}

export interface LineTextInput {
  ref: React.RefObject<HTMLInputElement>;
  /** Ставит фокус и каретку на нужную букву — вызывать внутри жеста пользователя. */
  focusAt: (at: number) => void;
  onInput: (event: FormEvent<HTMLInputElement>) => void;
  onSelect: (event: FormEvent<HTMLInputElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * Невидимое поле, которое делает строку песни печатаемой.
 *
 * Раньше, чтобы стереть букву, надо было нажать «Править слова» и строка подменялась
 * полем: аккорды на время правки пропадали, а привычный ритм «тап — аккорд» ломался.
 * Теперь поле лежит поверх строки прозрачным и не ловит указатель, поэтому вёрстка
 * с ячейками остаётся прежней — аккорды по-прежнему раздвигают слова и видны во
 * время набора, а каретку и раскладку редактор рисует сам.
 *
 * Значение поля — настоящий текст строки, а не заглушка: от этого зависят автозамена,
 * подсказки и свайп-набор на телефоне.
 */
export function useLineTextInput({
  text,
  caretAt,
  onType,
  onCaret,
  onLeave,
}: UseLineTextInputOptions): LineTextInput {
  const ref = useRef<HTMLInputElement>(null);

  // Пока поле в фокусе, значение принадлежит ему, а не контенту: `setLineText`
  // обрезает хвостовые пробелы, и слепая синхронизация стирала бы пробел прямо
  // под пальцем. Сверяемся по обрезанному значению — тогда и отказ (набрали `[`),
  // и отмена возвращают поле к содержимому песни сами собой.
  useEffect(() => {
    const input = ref.current;
    if (!input || input.value.trimEnd() === text) return;

    const focused = document.activeElement === input;
    const at = Math.min(input.selectionStart ?? text.length, text.length);
    input.value = text;
    if (focused) input.setSelectionRange(at, at);
  }, [text]);

  // Маркер двигает не только человек: строку вставили через «+ Добавить», или он сам
  // перескочил к следующему слову после поставленного аккорда. Тогда каретка поля
  // обязана уехать следом — иначе набранная буква встанет не туда, куда показывает
  // маркер. Фокус переводим здесь, а не в обработчике: новой строки в момент клика
  // ещё не существовало. Эффект после discrete-события идёт тем же тиком, поэтому
  // на iOS это всё ещё «внутри жеста» и клавиатура открывается.
  useEffect(() => {
    const input = ref.current;
    if (!input || caretAt === null) return;

    if (document.activeElement !== input) input.focus();
    const at = Math.max(0, Math.min(caretAt, input.value.length));
    if (input.selectionStart !== at) input.setSelectionRange(at, at);
  }, [caretAt]);

  const focusAt = useCallback((at: number) => {
    const input = ref.current;
    if (!input) return;

    const clamped = Math.max(0, Math.min(at, input.value.length));
    input.focus();
    input.setSelectionRange(clamped, clamped);
  }, []);

  const onInput = useCallback(
    (event: FormEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      if (onType(input.value, input.selectionStart ?? input.value.length)) return;

      // Правку отвергли: контент не изменился, а в поле уже лежит отвергнутое
      // значение. Не вернуть его — значит потерять строку, потому что следующая же
      // буква запишется поверх. Синхронизация по `text` тут не поможет: она
      // срабатывает на изменение контента, а его-то как раз и не было.
      input.value = text;
      const back = Math.max(0, Math.min(caretAt ?? text.length, text.length));
      input.setSelectionRange(back, back);
    },
    [caretAt, onType, text],
  );

  const onSelect = useCallback(
    (event: FormEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      onCaret(input.selectionStart ?? 0);
    },
    [onCaret],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Escape" && event.key !== "Enter") return;

      // Из текста выходим явно: иначе `Esc` ушёл бы наверх, снял выделение, а
      // клавиатура на телефоне осталась бы стоять над пустым редактором.
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.blur();
      onLeave();
    },
    [onLeave],
  );

  return { ref, focusAt, onInput, onSelect, onKeyDown };
}
