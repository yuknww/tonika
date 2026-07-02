import { useEffect, useState } from "react";

import type { SectionNavItem } from "@/features/prepare/sectionNotes";

interface StructureViewProps {
  sections: SectionNavItem[];
  notesByIndex: Map<number, string>;
  /** Сброс отметки «мы здесь» при смене песни (передавайте индекс/id текущей песни). */
  resetKey: unknown;
}

/**
 * Режим «Структура» для live: крупный список секций по порядку без текста и аккордов —
 * барабанщику важно знать, что за чем идёт и сколько частей осталось, а не слова песни.
 * Тап по секции отмечает «мы здесь» (только локально, сбрасывается при смене песни).
 */
export function StructureView({ sections, notesByIndex, resetKey }: StructureViewProps) {
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);

  useEffect(() => {
    setCurrentIndex(null);
  }, [resetKey]);

  if (sections.length === 0) {
    return <p className="text-[15px] text-stageDim">В песне не размечены секции (# Куплет, # Припев…).</p>;
  }

  const remaining = currentIndex === null ? sections.length : sections.length - currentIndex - 1;

  return (
    <div>
      <p className="mb-5 font-mono text-[12px] uppercase tracking-[0.14em] text-stageDim">
        {sections.length} {pluralizeSections(sections.length)}
        {currentIndex !== null && ` · осталось ${remaining}`}
      </p>
      <ol className="space-y-3">
        {sections.map((section, index) => {
          const isCurrent = currentIndex === section.section_index;
          const note = notesByIndex.get(section.section_index);
          return (
            <li key={section.section_index}>
              <button
                type="button"
                onClick={() =>
                  setCurrentIndex((value) => (value === section.section_index ? null : section.section_index))
                }
                className={`flex w-full items-start gap-4 rounded-3xl border px-5 py-4 text-left transition active:scale-[0.99] ${
                  isCurrent ? "border-glow/50 bg-glow/15" : "border-stageLine bg-white/5"
                }`}
              >
                <span
                  className={`mt-0.5 font-mono text-lg font-bold ${isCurrent ? "text-glow" : "text-stageDim"}`}
                  aria-hidden
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-2xl leading-tight text-stageText">
                    {section.title}
                  </span>
                  {note && (
                    <span className="mt-1.5 block text-[14px] leading-relaxed text-stageText/80">{note}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function pluralizeSections(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "секция";
  if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) return "секции";
  return "секций";
}
