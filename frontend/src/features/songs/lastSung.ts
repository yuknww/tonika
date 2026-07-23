import { formatRelativeDays } from "@/lib/dates";

/** Подпись «когда пели последний раз» для мета-строки карточки песни. */
export function formatLastSung(lastSungAt: string | null | undefined): string {
  return lastSungAt ? formatRelativeDays(lastSungAt) : "ещё не пели";
}
