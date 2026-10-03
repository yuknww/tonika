import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { ArrowLeft } from "@/design/icons";

interface FullscreenChordEditorProps {
  viewport: CSSProperties;
  onClose: () => void;
  controls: ReactNode;
  children: ReactNode;
}

/** Отдельный рабочий экран поверх формы: одна прокрутка, без навигации приложения. */
export function FullscreenChordEditor({ viewport, onClose, controls, children }: FullscreenChordEditorProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, []);

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-theme="wax"
      style={viewport}
      className="fixed inset-0 z-50 flex min-h-0 min-w-0 flex-col overflow-hidden bg-paper text-ink"
      onKeyDownCapture={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        if (event.key !== "Tab") return;
        const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input, textarea, [tabindex="0"]',
        ) ?? []).filter((item) => item.offsetParent !== null);
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          ref={closeRef}
          type="button"
          aria-label="Вернуться к форме песни"
          onClick={onClose}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-card transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
        >
          <ArrowLeft width={18} height={18} />
        </button>
        <h2 id={titleId} className="sr-only">Редактор текста и аккордов</h2>
        <div className="min-w-0 flex-1">{controls}</div>
        <button type="button" onClick={onClose} className="min-h-11 rounded-2xl px-3 text-[13px] font-semibold text-emberStrong transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember">
          Готово
        </button>
      </div>
      <section aria-label="Лист песни" className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</section>
    </div>,
    document.body,
  );
}
