import { useCallback, useRef, useState } from "react";

/** Сколько снимков держим — правка пальцем промахивается, отмена нужна не одна. */
const LIMIT = 30;

/**
 * Отмена для визуального режима.
 *
 * Дешёвая, потому что каждая операция редактора — это `content → content`, то есть
 * стек обычных строк на несколько килобайт. В `textarea` работает нативная отмена
 * браузера, поэтому стек намеренно свой и только для визуальных правок.
 */
export function useContentHistory(): {
  canUndo: boolean;
  push: (content: string) => void;
  undo: () => string | null;
  reset: () => void;
} {
  const stack = useRef<string[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const push = useCallback((content: string) => {
    stack.current.push(content);
    if (stack.current.length > LIMIT) stack.current.shift();
    setCanUndo(true);
  }, []);

  const undo = useCallback(() => {
    const previous = stack.current.pop() ?? null;
    setCanUndo(stack.current.length > 0);
    return previous;
  }, []);

  const reset = useCallback(() => {
    stack.current = [];
    setCanUndo(false);
  }, []);

  return { canUndo, push, undo, reset };
}
