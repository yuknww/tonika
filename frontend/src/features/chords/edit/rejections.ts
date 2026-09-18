/**
 * Почему правка не применилась — и что об этом сказать пользователю.
 *
 * Отказ обязан объяснять, как исправить: «не получилось» без причины оставляет
 * человека с песней, которую он не может доправить, и без понимания почему.
 */
export type ChordEditRejection =
  | "line-not-found"
  | "not-a-lyric-line"
  | "literal-bracket"
  | "invalid-chord"
  | "no-chord"
  | "not-editable-text"
  | "not-a-section"
  | "text-has-bracket"
  | "text-multiline"
  | "text-is-directive"
  | "line-keeps-chords"
  | "empty-title";

export const REJECTION_TEXT: Record<ChordEditRejection, string> = {
  "line-not-found": "Строка не найдена",
  "not-a-lyric-line": "В эту строку аккорд не поставить",
  "literal-bracket": "В строке незакрытая скобка [ — исправьте во вкладке «ChordPro»",
  "invalid-chord": "Не похоже на аккорд: нужна латинская нота A–G, например Gsus4 или C/E",
  "no-chord": "Этого аккорда здесь больше нет",
  "not-editable-text": "В этой строке нет слов для правки",
  "not-a-section": "Это не заголовок секции",
  "text-has-bracket": "Скобки [ ] в тексте не нужны: аккорды ставятся тапом по слову",
  "text-multiline": "Здесь правится одна строка — перенос строки не вставить",
  "text-is-directive": "Строка не может начинаться с # или { — это служебные символы ChordPro",
  "line-keeps-chords": "Чтобы стереть слова целиком, сначала удалите аккорды строки",
  "empty-title": "Название секции не может быть пустым",
};
