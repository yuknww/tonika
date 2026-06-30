import { useEffect } from "react";

interface RealtimeToastBannerProps {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
}

/** Тост real-time событий: сверху на мобайле, у колокольчика на десктопе, с ручным закрытием. */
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
    <div
      className="pointer-events-auto fixed inset-x-0 top-4 z-50 flex justify-center px-4 md:inset-x-auto md:right-4 md:top-4 md:justify-end"
    >
      <div
        role="status"
        aria-live="polite"
        className="animate-riseIn flex w-[min(22rem,calc(100vw-2rem))] items-start gap-2 rounded-2xl border border-line bg-ink px-4 py-3 shadow-warmLg"
      >
        <p className="flex-1 text-[14px] font-semibold leading-snug text-paper">{message}</p>
        <button
          type="button"
          aria-label="Закрыть"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-[20px] leading-none text-paper/70 transition-colors hover:text-paper active:scale-95"
          onClick={onDismiss}
        >
          ×
        </button>
      </div>
    </div>
  );
}
