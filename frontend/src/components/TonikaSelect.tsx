import { useCallback, useEffect, useId, useRef, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";

export interface TonikaSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface TonikaSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: TonikaSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  /** На mobile всегда sheet; на desktop popover. Порог для auto-sheet на desktop не используется. */
  sheetOnMobile?: boolean;
}

const MOBILE_MAX = 640;

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < MOBILE_MAX,
  );

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_MAX - 1}px)`);
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return mobile;
}

/** Кастомный select в стиле «Тёплый воск»: раскрывающийся список на desktop, sheet на mobile. */
export function TonikaSelect({
  label,
  value,
  onChange,
  options,
  placeholder = "Выберите…",
  disabled = false,
  sheetOnMobile = true,
}: TonikaSelectProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const listboxId = `${id}-listbox`;
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);
  const useSheet = sheetOnMobile && isMobile;

  const close = useCallback(() => {
    setOpen(false);
    setHighlight(-1);
  }, []);

  const selectOption = useCallback(
    (opt: TonikaSelectOption) => {
      if (opt.disabled) return;
      onChange(opt.value);
      close();
    },
    [onChange, close],
  );

  useEffect(() => {
    if (!open || useSheet) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, useSheet, close]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const enabled = options.filter((o) => !o.disabled);

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlight(Math.max(0, enabled.findIndex((o) => o.value === value)));
      } else if (highlight >= 0 && enabled[highlight]) {
        selectOption(enabled[highlight]!);
      }
      return;
    }

    if (e.key === "Escape") {
      close();
      return;
    }

    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, enabled.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    }
  };

  const trigger = (
    <button
      type="button"
      id={id}
      disabled={disabled}
      aria-labelledby={labelId}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open && !useSheet ? listboxId : undefined}
      onClick={() => !disabled && setOpen((v) => !v)}
      onKeyDown={onKeyDown}
      className="mt-1.5 flex min-h-11 w-full items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3 text-left text-[15px] shadow-warm transition hover:bg-card disabled:opacity-60"
    >
      <span className={selected ? "text-ink" : "text-muted"}>
        {selected?.label ?? placeholder}
      </span>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        width={16}
        height={16}
        className={`shrink-0 text-muted transition ${open ? "rotate-90" : ""}`}
        aria-hidden
      >
        <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );

  const listContent = (
    <ul
      id={listboxId}
      role="listbox"
      aria-labelledby={labelId}
      className={useSheet ? "space-y-1" : "max-h-60 overflow-y-auto py-1"}
    >
      {options.map((opt, index) => {
        const enabledIndex = options.filter((o) => !o.disabled).indexOf(opt);
        const isHighlighted = enabledIndex === highlight;
        const isSelected = opt.value === value;
        return (
          <li key={opt.value || `empty-${index}`} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              disabled={opt.disabled}
              onClick={() => selectOption(opt)}
              className={`flex min-h-11 w-full items-center rounded-xl px-3 text-left text-[15px] transition ${
                isSelected
                  ? "bg-emberSoft font-semibold text-emberStrong"
                  : isHighlighted
                    ? "bg-paper text-ink"
                    : "text-inkSoft hover:bg-paper"
              } disabled:opacity-40`}
            >
              {opt.label}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div ref={rootRef} className="block">
      <span id={labelId} className="text-[13px] font-semibold text-inkSoft">
        {label}
      </span>
      {trigger}

      {/* In-flow, не absolute — иначе на планшете перекрывает секции ниже (frontend.md §1.2). */}
      {open && !useSheet && (
        <div className="animate-riseIn mt-1 w-full rounded-2xl border border-line bg-card p-1 shadow-warmLg">
          {listContent}
        </div>
      )}

      {useSheet && (
        <BottomSheet open={open} onClose={close} title={label}>
          {listContent}
        </BottomSheet>
      )}
    </div>
  );
}
