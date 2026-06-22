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
    <div
      role="status"
      aria-live="polite"
      className="animate-riseIn fixed bottom-24 left-1/2 z-50 w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-line bg-ink px-4 py-3 text-center text-[14px] font-semibold text-paper shadow-warmLg md:bottom-8"
    >
      {message}
    </div>
  );
}
