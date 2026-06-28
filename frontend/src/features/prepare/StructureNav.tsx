import type { SectionNavItem } from "@/features/prepare/sectionNotes";

interface StructureNavProps {
  sections: SectionNavItem[];
  activeIndex: number | null;
  onSelect: (sectionIndex: number) => void;
  variant?: "day" | "stage";
  /** sidebar — колонка; chips — горизонтальный скролл; auto — chips на mobile, sidebar на lg */
  layout?: "sidebar" | "chips" | "auto";
}

/** Навигация по секциям ChordPro (sidebar или горизонтальные чипы). */
export function StructureNav({
  sections,
  activeIndex,
  onSelect,
  variant = "day",
  layout = "auto",
}: StructureNavProps) {
  if (sections.length === 0) return null;

  const isStage = variant === "stage";
  const activeClass = isStage
    ? "bg-glow/20 text-glow border-glow/40"
    : "bg-emberSoft text-emberStrong";
  const idleClass = isStage
    ? "bg-white/10 text-stageText border-transparent hover:bg-white/15"
    : "text-muted hover:bg-paper hover:text-ink border-transparent";

  const chipButtons = sections.map((section) => (
    <button
      key={section.section_index}
      type="button"
      onClick={() => onSelect(section.section_index)}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition active:scale-[0.98] ${
        activeIndex === section.section_index ? activeClass : idleClass
      }`}
    >
      <span className="max-w-[8rem] truncate">{section.title}</span>
      {section.hasNote && (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${isStage ? "bg-glow" : "bg-ember"}`}
          aria-hidden
        />
      )}
    </button>
  ));

  const sidebarButtons = sections.map((section) => (
    <li key={section.section_index}>
      <button
        type="button"
        onClick={() => onSelect(section.section_index)}
        className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition active:scale-[0.98] ${
          activeIndex === section.section_index ? activeClass : idleClass
        }`}
      >
        <span className="min-w-0 flex-1 truncate">{section.title}</span>
        {section.hasNote && (
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${isStage ? "bg-glow" : "bg-ember"}`}
            aria-hidden
          />
        )}
      </button>
    </li>
  ));

  if (layout === "chips") {
    return (
      <div>
        <SectionLabel isStage={isStage} />
        <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">{chipButtons}</div>
      </div>
    );
  }

  if (layout === "sidebar") {
    return (
      <aside className="w-40 shrink-0">
        <SectionLabel isStage={isStage} />
        <ul className="mt-3 space-y-1.5">{sidebarButtons}</ul>
      </aside>
    );
  }

  return (
    <>
      <div className="lg:hidden">
        <SectionLabel isStage={isStage} />
        <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">{chipButtons}</div>
      </div>
      <aside className="hidden w-40 shrink-0 lg:block">
        <SectionLabel isStage={isStage} />
        <ul className="mt-3 space-y-1.5">{sidebarButtons}</ul>
      </aside>
    </>
  );
}

function SectionLabel({ isStage }: { isStage: boolean }) {
  return (
    <p
      className={`font-mono text-[12px] uppercase tracking-[0.14em] ${
        isStage ? "text-stageDim" : "text-muted"
      }`}
    >
      Структура
    </p>
  );
}
