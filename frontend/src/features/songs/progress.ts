import type { MaterialProgressStatus } from "@/features/songs/types";

/** Статус «просмотрено» при сохранении после открытия разбора. */
export const MATERIAL_VIEWED: MaterialProgressStatus = "viewed";

/** Просмотрено ли (opened / viewed / done — legacy в БД). */
export function isMaterialViewed(status: MaterialProgressStatus | undefined): boolean {
  return status !== undefined && status !== "not_opened";
}

/** Подпись прогресса: только «новое» или «просмотрено». */
export function progressLabel(status: MaterialProgressStatus): string {
  return isMaterialViewed(status) ? "просмотрено" : "новое";
}

export function progressChipClass(status: MaterialProgressStatus): string {
  if (!isMaterialViewed(status)) {
    return "bg-emberSoft text-emberStrong";
  }
  return "bg-paper text-inkSoft border border-line";
}
