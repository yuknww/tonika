/** Базовая валидация ChordPro перед сохранением. */

export function validateChordProContent(content: string): string | null {
  const trimmed = content.trim();
  if (!trimmed) {
    return "Введите текст с аккордами в формате ChordPro";
  }

  let depth = 0;
  for (const char of trimmed) {
    if (char === "[") depth += 1;
    if (char === "]") depth -= 1;
    if (depth < 0) {
      return "Лишняя закрывающая скобка ] в ChordPro";
    }
  }
  if (depth > 0) {
    return "Незакрытая скобка [ в ChordPro";
  }

  return null;
}
