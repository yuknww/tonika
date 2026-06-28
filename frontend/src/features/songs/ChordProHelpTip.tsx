import { useCallback, useEffect, useRef, useState } from "react";

import { InfoCircle } from "@/design/icons";

const CHORDPRO_HELP = `Аккорды — в квадратных скобках перед слогом:
[G]Бог так благ, Он верен все[D]гда

# Куплет / # Припев — заголовки секций
{key: G} — тональность (необязательно)

Формы: [Em], [F#m7], [C/E] (бас через /)
Вступление — строка только с аккордами:
[C] [F/C] [G]`;

/** Подсказка по синтаксису ChordPro: hover на desktop, tap на mobile. */
export function ChordProHelpTip() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const hoverCapable = useRef(false);

  useEffect(() => {
    hoverCapable.current = window.matchMedia("(hover: hover)").matches;
  }, []);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label="Как расставлять аккорды в ChordPro"
        aria-expanded={open}
        aria-controls="chordpro-help-panel"
        onClick={() => setOpen((value) => !value)}
        onMouseEnter={() => {
          if (hoverCapable.current) setOpen(true);
        }}
        onMouseLeave={() => {
          if (hoverCapable.current) setOpen(false);
        }}
        className="grid h-6 w-6 place-items-center rounded-full text-muted transition hover:bg-paper hover:text-ember focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emberSoft"
      >
        <InfoCircle width={16} height={16} />
      </button>

      {open ? (
        <div
          id="chordpro-help-panel"
          role="tooltip"
          className="animate-riseIn absolute left-0 top-full z-20 mt-1.5 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-line bg-card p-3.5 shadow-warmLg"
        >
          <p className="text-[13px] font-semibold text-ink">Синтаксис ChordPro</p>
          <pre className="mt-2 whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-inkSoft">
            {CHORDPRO_HELP}
          </pre>
          <p className="mt-2 text-[12px] leading-snug text-muted">
            Аккорд — перед слогом. При импорте позиции могут сместиться.
          </p>
        </div>
      ) : null}
    </div>
  );
}
