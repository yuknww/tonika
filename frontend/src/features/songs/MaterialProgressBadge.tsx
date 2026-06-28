import type { MaterialProgressStatus } from "@/features/songs/types";
import { progressChipClass, progressLabel } from "@/features/songs/progress";

interface MaterialProgressBadgeProps {
  status: MaterialProgressStatus;
  /** Компактный вариант для карточки песни («2 новых»). */
  count?: number;
}

/** Чип прогресса или счётчик новых разборов (единый стиль Home / Song / библиотека). */
export function MaterialProgressBadge({ status, count }: MaterialProgressBadgeProps) {
  if (count !== undefined && count > 0) {
    return (
      <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[11px] font-bold text-emberStrong">
        {pluralNew(count)}
      </span>
    );
  }

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${progressChipClass(status)}`}
    >
      {progressLabel(status)}
    </span>
  );
}

function pluralNew(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod100 >= 11 && mod100 <= 14) return `${count} новых`;
  if (mod10 === 1) return `${count} новый`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} новых`;
  return `${count} новых`;
}
