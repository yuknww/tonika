import { Pause, Scroll, Settings } from "@/design/icons";

interface LiveFooterProps {
  current: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  autoScrollEnabled: boolean;
  onToggleAutoScroll: () => void;
  onOpenSettings: () => void;
}

/** Тонкая нижняя панель live: одна строка — навигация по сет-листу, автоскролл, настройки. */
export function LiveFooter({
  current,
  total,
  onPrev,
  onNext,
  autoScrollEnabled,
  onToggleAutoScroll,
  onOpenSettings,
}: LiveFooterProps) {
  return (
    <footer className="sticky bottom-0 border-t border-stageLine bg-stage/90 px-4 py-3 backdrop-blur md:px-8">
      <div
        className="mx-auto flex max-w-4xl items-center justify-between gap-2"
        role="navigation"
        aria-label="Навигация по сет-листу"
      >
        <button
          type="button"
          onClick={onPrev}
          disabled={current <= 0}
          className="rounded-full bg-white/10 px-4 py-2.5 text-[13px] font-semibold text-stageText disabled:opacity-40"
        >
          ← Пред.
        </button>

        <span className="font-mono text-[12px] text-stageDim">
          {current + 1} / {total}
        </span>

        <button
          type="button"
          onClick={onToggleAutoScroll}
          aria-pressed={autoScrollEnabled}
          aria-label={autoScrollEnabled ? "Остановить автоскролл" : "Запустить автоскролл"}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-95 ${
            autoScrollEnabled ? "bg-ember text-onAccent shadow-glow" : "bg-white/10 text-stageText"
          }`}
        >
          {autoScrollEnabled ? <Pause width={18} height={18} /> : <Scroll width={18} height={18} />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Настройки отображения"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-stageText transition active:scale-95"
        >
          <Settings width={18} height={18} />
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={current >= total - 1}
          className="rounded-full bg-white/10 px-4 py-2.5 text-[13px] font-semibold text-stageText disabled:opacity-40"
        >
          След. →
        </button>
      </div>
    </footer>
  );
}
