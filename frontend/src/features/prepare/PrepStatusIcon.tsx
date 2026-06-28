import type { SongPrepStatus } from "@/features/prepare/types";

interface PrepStatusIconProps {
  status: SongPrepStatus;
}

/** Иконка статуса подготовки: ✓ / ◐ / ○ */
export function PrepStatusIcon({ status }: PrepStatusIconProps) {
  if (status === "ready") {
    return (
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sageSoft text-[15px] font-bold text-sage"
        aria-label="Разобрал"
      >
        ✓
      </span>
    );
  }

  if (status === "in_progress") {
    return (
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emberSoft text-[13px] font-bold text-emberStrong"
        aria-label="В процессе"
      >
        ◐
      </span>
    );
  }

  return (
    <span
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-[13px] text-muted"
      aria-label="Ещё не открывал"
    >
      ○
    </span>
  );
}
