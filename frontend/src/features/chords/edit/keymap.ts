import type { EditorAction, EditorMode } from "@/features/chords/edit/editorState";

/** Что человек имел в виду, нажав клавишу. */
export type KeyIntent = { kind: "action"; action: EditorAction } | null;

/** Нажатие без DOM: только то, от чего зависит раскладка. */
export interface KeyPress {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * Раскладка клавиш редактора — чистая функция, чтобы её можно было проверить.
 *
 * `.tsx`-тесты в проекте не запускаются, а раскладка ровно то место, где ошибку
 * видно только руками: перепутанное направление стрелки или съеденная клавиша.
 *
 * Клавиши достаются редактору **только на выбранном аккорде**. Раньше буквы `A`–`G`
 * открывали ввод аккорда, а цифры `1`–`7` ставили ступень — теперь слова набираются
 * прямо в строке, и эти клавиши принадлежат тексту. Ручной ввод аккорда и ступени
 * переехали в меню «+ Добавить», где их видно, а не надо помнить.
 */
export function keyIntent(press: KeyPress, mode: EditorMode): KeyIntent {
  // Сочетания с модификаторами принадлежат браузеру и форме: Cmd+Z, Ctrl+A.
  if (press.ctrlKey || press.metaKey || press.altKey) return null;

  const { key } = press;

  if (key === "Escape") return { kind: "action", action: { type: "cancel" } };
  if (mode.kind !== "chord") return null;

  if (key === "ArrowLeft" || key === "ArrowRight") {
    return {
      kind: "action",
      action: {
        type: "nudge",
        delta: key === "ArrowRight" ? 1 : -1,
        granularity: press.shiftKey ? "word" : "char",
      },
    };
  }

  if (key === "Delete" || key === "Backspace") {
    return { kind: "action", action: { type: "remove" } };
  }

  return null;
}
