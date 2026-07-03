import { Check, X } from "@/design/icons";
import {
  PLAN_FEATURE_ROWS,
  PLAN_META,
  type PlanFeatureValue,
  type PlanId,
} from "@/features/subscription/plans";

interface PlanCompareTableProps {
  currentPlan: PlanId | null;
  defaultOpen?: boolean;
}

function FeatureCell({ value }: { value: PlanFeatureValue }) {
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1 text-muted/60">
        <X width={14} height={14} strokeWidth={2.4} />
        <span className="sr-only">Нет</span>
      </span>
    );
  }

  if (value === true) {
    return (
      <span className="inline-flex items-center text-sage">
        <Check width={14} height={14} strokeWidth={2.4} />
        <span className="sr-only">Да</span>
      </span>
    );
  }

  return <span className="text-[13px] text-ink">{value}</span>;
}

/** Разворачиваемая таблица полного сравнения тарифов. */
export function PlanCompareTable({ currentPlan, defaultOpen = false }: PlanCompareTableProps) {
  return (
    <details className="animate-riseIn mt-6 rounded-4xl border border-line bg-card shadow-warm" open={defaultOpen}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:content-none">
        <span className="font-semibold text-ink">Полное сравнение возможностей</span>
        <span className="text-[13px] text-muted">Развернуть</span>
      </summary>

      <div className="overflow-x-auto border-t border-lineSoft pb-4 pt-3">
        <table className="w-full min-w-[460px] border-separate border-spacing-0 text-left">
          <colgroup>
            <col className="min-w-[150px]" />
            <col className="w-[92px]" />
            <col className="w-[92px]" />
            <col className="w-[92px]" />
          </colgroup>
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-card py-2 pl-4 pr-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Возможность
              </th>
              {(["free", "team", "pro"] as PlanId[]).map((planId) => {
                const isCurrent = planId === currentPlan;
                return (
                  <th
                    key={planId}
                    className={`py-2 pr-4 text-center text-[13px] font-semibold align-top ${
                      isCurrent ? "text-emberStrong" : "text-ink"
                    }`}
                  >
                    {PLAN_META[planId].name}
                    {isCurrent && (
                      <span className="block text-[10px] font-medium text-muted">текущий</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {PLAN_FEATURE_ROWS.map((row) => (
              <tr key={row.label} className="border-t border-lineSoft">
                <td className="sticky left-0 z-10 bg-card py-2.5 pl-4 pr-2 text-[13px] text-ink">
                  {row.label}
                </td>
                {(["free", "team", "pro"] as PlanId[]).map((planId) => {
                  const value = row[planId];
                  const isCurrent = planId === currentPlan;
                  return (
                    <td
                      key={planId}
                      className={`whitespace-nowrap py-2.5 pr-4 text-center align-middle text-[13px] ${
                        isCurrent ? "bg-emberSoft/30" : ""
                      }`}
                    >
                      <FeatureCell value={value} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
