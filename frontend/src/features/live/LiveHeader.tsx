import { ArrowLeft } from "@/design/icons";

interface LiveHeaderProps {
  title: string;
  currentIndex: number;
  total: number;
  nextTitle: string | null;
  onBack: () => void;
  onScrollToTop: () => void;
}

/** Верхняя шапка live: назад к служению, позиция в сет-листе, название текущей песни. */
export function LiveHeader({ title, currentIndex, total, nextTitle, onBack, onScrollToTop }: LiveHeaderProps) {
  return (
    <header className="z-10 flex shrink-0 items-center gap-3 border-b border-stageLine bg-stage/85 px-4 py-3 backdrop-blur md:px-8">
      <button
        type="button"
        onClick={onBack}
        aria-label="Назад к служению"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-stageText transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-glow active:scale-95"
      >
        <ArrowLeft width={18} height={18} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
          {currentIndex + 1} из {total}
          {nextTitle ? ` · следующая: ${nextTitle}` : ""}
        </p>
        <h1 aria-label={title} className="font-display text-xl leading-none">
          <button
            type="button"
            onClick={onScrollToTop}
            aria-label={`${title} — в начало песни`}
            title="В начало песни"
            className="block min-h-11 w-full truncate rounded-lg text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-glow active:opacity-70"
          >
            {title}
          </button>
        </h1>
      </div>
    </header>
  );
}
