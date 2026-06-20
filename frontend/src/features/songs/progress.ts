import type { MaterialProgressStatus } from "@/features/songs/types";

const LABELS: Record<MaterialProgressStatus, string> = {
  not_opened: "новое",
  opened: "открыл",
  viewed: "посмотрел",
  done: "готово",
};

const ORDER: MaterialProgressStatus[] = ["not_opened", "opened", "viewed", "done"];

/** Подпись прогресса для чипа (как в демо Song.tsx). */
export function progressLabel(status: MaterialProgressStatus): string {
  return LABELS[status];
}

/** Следующий статус по клику на чип. */
export function nextProgressStatus(status: MaterialProgressStatus): MaterialProgressStatus {
  const index = ORDER.indexOf(status);
  return ORDER[(index + 1) % ORDER.length] ?? "opened";
}

export function progressChipClass(status: MaterialProgressStatus): string {
  if (status === "done") {
    return "bg-sageSoft text-[#42562f]";
  }
  if (status === "not_opened") {
    return "bg-emberSoft text-emberStrong";
  }
  return "bg-paper text-inkSoft border border-line";
}
