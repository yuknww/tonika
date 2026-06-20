/** Типовые переходы между песнями (см. domain-model.md). */
export const TRANSITION_PRESETS = [
  { value: "", label: "Без перехода" },
  { value: "сразу дальше", label: "Сразу дальше" },
  { value: "молитва", label: "Молитва" },
  { value: "пастор выходит", label: "Пастор выходит" },
  { value: "__custom__", label: "Свой текст…" },
] as const;
