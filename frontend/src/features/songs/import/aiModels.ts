/** Профили AI-моделей для импорта файлов и фото. */

export type ImportAiModelTier = "standard" | "fast";

export const IMPORT_AI_MODEL_OPTIONS: {
  id: ImportAiModelTier;
  label: string;
  hint: string;
}[] = [
  {
    id: "standard",
    label: "Стандартная",
    hint: "Лучше распознаёт фото",
  },
  {
    id: "fast",
    label: "Быстрая",
    hint: "Быстрее на сложных PDF/Word",
  },
];
