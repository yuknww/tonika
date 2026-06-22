interface ToggleSwitchProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label: string;
  description?: string;
}

/** Доступный переключатель (role=switch), тач-цель ≥ 44px. */
export function ToggleSwitch({
  id,
  checked,
  onChange,
  disabled = false,
  label,
  description,
}: ToggleSwitchProps) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block font-semibold text-ink">
          {label}
        </label>
        {description && (
          <p id={`${id}-desc`} className="mt-0.5 text-[13px] text-muted">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition active:scale-95 disabled:opacity-50 ${
          checked ? "bg-ember" : "bg-line"
        }`}
      >
        <span
          aria-hidden
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-card shadow-warm transition ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
        <span className="sr-only">{label}</span>
      </button>
    </div>
  );
}
