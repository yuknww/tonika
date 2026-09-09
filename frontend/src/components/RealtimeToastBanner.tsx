import { useEffect } from "react";

import { X } from "@/design/icons";

interface RealtimeToastBannerProps {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
}

/** Тост real-time событий: под шапкой, по центру на мобайле и справа на десктопе. */
export function RealtimeToastBanner({
  message,
  onDismiss,
  durationMs = 4500,
}: RealtimeToastBannerProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, onDismiss]);

  return (
    // Обёртка не ловит клики: иначе прозрачная полоса во всю ширину экрана
    // на несколько секунд перекрывает шапку. Кликабельна только сама плашка.
    // top-[5.25rem] — ниже sticky-шапки команды (69px), чтобы не накрывать колокольчик.
    <div className="pointer-events-none fixed inset-x-0 top-[5.25rem] z-50 flex justify-center px-4 md:inset-x-auto md:right-4 md:justify-end">
      <div
        role="status"
        aria-live="polite"
        className="animate-riseIn pointer-events-auto flex max-w-[min(24rem,calc(100vw-2rem))] items-center gap-2 rounded-2xl border border-line bg-ink py-1.5 pl-4 pr-1.5 shadow-warmLg"
      >
        <p className="min-w-0 text-[14px] font-semibold leading-snug text-paper">{message}</p>
        <button
          type="button"
          aria-label="Закрыть уведомление"
          onClick={onDismiss}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-paper/80 transition hover:bg-white/10 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-95"
        >
          <X width={16} height={16} />
        </button>
      </div>
    </div>
  );
}
