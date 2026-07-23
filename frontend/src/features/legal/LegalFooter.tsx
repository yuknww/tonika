import { Link } from "react-router-dom";

import { LEGAL_NAV_ITEMS, LEGAL_ROUTES } from "@/features/legal/links";

interface LegalFooterProps {
  /** Компактный вариант для тёмного Welcome-экрана. */
  variant?: "light" | "dark";
  className?: string;
}

/** Ссылки на юридические документы. */
export function LegalFooter({ variant = "light", className }: LegalFooterProps) {
  const isDark = variant === "dark";

  const linkClass = isDark
    ? "text-stageDim underline decoration-stageDim/40 underline-offset-2 transition hover:text-stageText"
    : "text-muted underline decoration-muted/40 underline-offset-2 transition hover:text-ink";

  const metaClass = isDark ? "text-stageDim/70" : "text-muted";

  return (
    <footer className={className}>
      <nav
        className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[12px]"
        aria-label="Юридические документы"
      >
        {LEGAL_NAV_ITEMS.map((item, index) => (
          <span key={item.id} className="inline-flex items-center gap-3">
            {index > 0 && (
              <span className={metaClass} aria-hidden="true">
                ·
              </span>
            )}
            <Link to={LEGAL_ROUTES[item.id]} className={linkClass}>
              {item.label}
            </Link>
          </span>
        ))}
      </nav>
    </footer>
  );
}
