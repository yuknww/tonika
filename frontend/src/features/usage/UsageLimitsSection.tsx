import type { UsageRead } from "@/features/usage/api";
import { buildUsageMeters, formatPlanLabel, usagePercent } from "@/features/usage/format";

interface UsageLimitsSectionProps {
  usage: UsageRead;
  teamName: string;
}

/** Счётчики usage и лимиты тарифа. При превышении показываем пометку «превышен лимит». */
export function UsageLimitsSection({ usage, teamName }: UsageLimitsSectionProps) {
  const meters = buildUsageMeters(usage);
  const overLimit = meters.some((m) => m.limit != null && m.used > m.limit);

  return (
    <section className="animate-riseIn mt-7 rounded-4xl border border-line bg-card p-5 shadow-warm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">
            Лимиты тарифа
          </p>
          <p className="mt-1 font-display text-xl text-ink">{teamName}</p>
        </div>
        <span className="shrink-0 rounded-full bg-sageSoft px-3 py-1 text-[12px] font-semibold text-[#42562f]">
          {formatPlanLabel(usage.plan)}
        </span>
      </div>

      {overLimit && (
        <p className="mt-4 rounded-2xl border border-claretSoft bg-claretSoft/40 px-4 py-2.5 text-[13px] text-claret">
          Превышен лимит тарифа — часть контента и участников заблокирована. Вернитесь
          на старший тариф или уменьшите состав.
        </p>
      )}

      <ul className="mt-5 space-y-4">
        {meters.map((meter) => {
          const pct = usagePercent(meter.used, meter.limit);
          const isOver = meter.limit != null && meter.used > meter.limit;
          const limitLabel =
            meter.limit == null ? "без лимита" : meter.formatValue(meter.limit);

          return (
            <li key={meter.label}>
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="font-semibold text-ink">{meter.label}</span>
                <span className={isOver ? "font-semibold text-claret" : "text-muted"}>
                  {meter.formatValue(meter.used)} / {limitLabel}
                  {isOver && " · превышен"}
                </span>
              </div>
              {pct != null && (
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-paper"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${meter.label}: ${pct}%`}
                >
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct >= 90 ? "bg-claret" : pct >= 70 ? "bg-ember" : "bg-sage"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-[12px] text-muted">
        Лимиты тарифа активны: при превышении добавление нового ограничивается.
      </p>
    </section>
  );
}
