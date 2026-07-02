import { maxYearlyDiscountPercent, type BillingPeriod } from "@/features/subscription/plans";

interface BillingToggleProps {
  period: BillingPeriod;
  onChange: (period: BillingPeriod) => void;
}

/** Переключатель периода оплаты: месяц / год со скидкой. */
export function BillingToggle({ period, onChange }: BillingToggleProps) {
  const discount = maxYearlyDiscountPercent();

  return (
    <div
      className="inline-flex rounded-2xl border border-line bg-paper p-1"
      role="group"
      aria-label="Период оплаты"
    >
      <button
        type="button"
        onClick={() => onChange("monthly")}
        className={`min-h-11 rounded-xl px-4 py-2 text-[14px] font-semibold transition ${
          period === "monthly" ? "bg-card text-ink shadow-warm" : "text-muted"
        }`}
      >
        В месяц
      </button>
      <button
        type="button"
        onClick={() => onChange("yearly")}
        className={`flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-[14px] font-semibold transition ${
          period === "yearly" ? "bg-card text-ink shadow-warm" : "text-muted"
        }`}
      >
        В год
        {discount > 0 && (
          <span className="rounded-full bg-emberSoft px-2 py-0.5 text-[11px] font-semibold text-emberStrong">
            −{discount}%
          </span>
        )}
      </button>
    </div>
  );
}
