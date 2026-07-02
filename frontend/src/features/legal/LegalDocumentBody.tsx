import { Link } from "react-router-dom";

import type { LegalSection } from "@/features/legal/types";

/** Простой рендер **жирного** в тексте абзаца. */
function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

interface LegalDocumentBodyProps {
  sections: LegalSection[];
}

/** Тело юридического документа: разделы и абзацы. */
export function LegalDocumentBody({ sections }: LegalDocumentBodyProps) {
  return (
    <article className="space-y-8">
      {sections.map((section) => (
        <section key={section.heading}>
          <h2 className="font-display text-xl text-ink">{section.heading}</h2>
          <div className="mt-3 space-y-3">
            {section.paragraphs.map((paragraph, paragraphIndex) => (
              <p
                key={`${section.heading}-${paragraphIndex}`}
                className="text-[15px] leading-relaxed text-inkSoft"
              >
                {renderInline(paragraph)}
              </p>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}

interface LegalInlineLinkProps {
  to: string;
  children: string;
  className?: string;
}

/** Ссылка на другой юридический документ внутри текста UI. */
export function LegalInlineLink({ to, children, className }: LegalInlineLinkProps) {
  return (
    <Link
      to={to}
      className={
        className ??
        "underline decoration-inkSoft/40 underline-offset-2 transition hover:text-ink hover:decoration-ink/60"
      }
    >
      {children}
    </Link>
  );
}
