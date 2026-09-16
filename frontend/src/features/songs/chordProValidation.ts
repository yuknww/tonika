/** Валидация ChordPro: блокирующая перед сохранением и мягкие предупреждения для редактора. */

import { parseChord } from "@/features/chords/parseChord";
import { parseChordPro } from "@/features/chords/parseChordPro";
import { isValidKey } from "@/features/chords/notes";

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

/** Мягкое замечание по строке ChordPro: показываем, но сохранять не мешаем. */
export interface ChordProWarning {
  /** Номер строки с единицы — как её видит человек. */
  line: number;
  message: string;
}

/**
 * Собирает замечания, из-за которых песню всё равно можно сохранить.
 *
 * Блокировать сохранение из-за них нельзя: тексты приходят из AI-импорта и распознавания
 * фотографий, мусор в них — норма, и запретить сохранить наполовину разобранную песню значит
 * потерять всю работу. Поэтому это подсказки, а не ошибки.
 */
export function collectChordProWarnings(content: string): ChordProWarning[] {
  const warnings: ChordProWarning[] = [];
  const seenChords = new Set<string>();

  // Инвариант парсера: одна строка исходника — ровно один блок, поэтому индекс блока
  // и есть номер строки (закреплено тестом в parseChordPro.test.ts).
  parseChordPro(content).blocks.forEach((block, index) => {
    const line = index + 1;

    if (block.type === "directive" && block.name === "key" && !isValidKey(block.value)) {
      warnings.push({
        line,
        message: `Тональность «${block.value}» не распознана: нужна латинская нота A–G, например Am или F#`,
      });
      return;
    }

    if (block.type !== "lyric") return;

    for (const { chord } of block.chords) {
      if (parseChord(chord) !== null || seenChords.has(chord)) continue;
      seenChords.add(chord);
      warnings.push({
        line,
        message: `Аккорд «${chord}» не распознан: он не будет транспонироваться`,
      });
    }

    // Незакрытая «[» осталась в тексте — визуальный редактор такую строку не правит,
    // потому что вставка аккорда рядом склеила бы две скобки в одну.
    if (block.text.includes("[")) {
      warnings.push({
        line,
        message: "Незакрытая скобка [ — правьте эту строку во вкладке «ChordPro»",
      });
    }
  });

  return warnings;
}
