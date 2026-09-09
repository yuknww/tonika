import { useEffect } from "react";

interface ToastBannerProps {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
}

/** Простой тост для подтверждения действий (без внешних зависимостей). */
export function ToastBanner({ message, onDismiss, durationMs = 3200 }: ToastBannerProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, onDismiss]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8">
      <div
        role="status"
        aria-live="polite"
        className="animate-riseIn max-w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-line bg-ink px-4 py-3 text-center text-[14px] font-semibold text-paper shadow-warmLg"
      >
        {message}
      </div>
    </div>
  );
}
