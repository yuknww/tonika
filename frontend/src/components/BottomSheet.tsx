import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** id корневого элемента для aria-labelledby */
  titleId?: string;
  /** stage — тёмная тема для live mode */
  variant?: "day" | "stage";
}

/** Нижняя панель на телефоне, центрированная модалка на `sm+`: затемнение и закрытие по Esc. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
  titleId = "bottom-sheet-title",
  variant = "day",
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-6"
    >
      <button
        type="button"
        aria-label="Закрыть"
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="region"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : "Панель"}
        className={`animate-riseIn relative max-h-[85vh] w-full overflow-y-auto rounded-t-4xl border px-5 pb-8 pt-4 shadow-warmLg sm:max-w-lg sm:rounded-4xl sm:px-6 sm:pb-6 sm:pt-6 ${
          variant === "stage" ? "stage-sheet stage-scroll border-stageLine bg-stageCard !pb-[max(2rem,env(safe-area-inset-bottom))]" : "border-line bg-card"
        }`}
      >
        <div
          className={`mx-auto mb-4 h-1 w-10 rounded-full sm:hidden ${variant === "stage" ? "bg-stageLine" : "bg-line"}`}
          aria-hidden
        />
        {title && (
          <h2
            id={titleId}
            className={`mb-4 font-display text-xl ${variant === "stage" ? "text-stageText" : "text-ink"}`}
          >
            {title}
          </h2>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}
