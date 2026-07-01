import { Check, X } from "@/design/icons";
import {
  getPlanFeatures,
  SUPPORT_CONTACT_URL,
  type PlanFeatureValue,
  type PlanInfo,
} from "@/features/subscription/plans";

interface PlanCardProps {
  plan: PlanInfo;
  isCurrent: boolean;
}

function FeatureRow({ label, value }: { label: string; value: PlanFeatureValue }) {
  if (value === false) {
    return (
      <li className="flex items-start gap-2.5 text-[14px] text-muted/70">
        <span className="mt-0.5 shrink-0 text-muted/50">
          <X width={16} height={16} strokeWidth={2.4} />
        </span>
        <span>{label}</span>
      </li>
    );
  }

  const displayText = value === true ? label : `${label} — ${value}`;

  return (
    <li className="flex items-start gap-2.5 text-[14px] text-ink">
      <span className="mt-0.5 shrink-0 text-sage">
        <Check width={16} height={16} strokeWidth={2.4} />
      </span>
      <span>{displayText}</span>
    </li>
  );
}

/** Светлая карточка тарифа на витрине (Warm Wax). Единый список фич с галочкой/крестиком. */
export function PlanCard({ plan, isCurrent }: PlanCardProps) {
  const accent = plan.recommended;
  const features = getPlanFeatures(plan.id);

  return (
    <section
      className={`animate-riseIn flex h-full flex-col rounded-4xl border bg-card p-5 shadow-warm ${
        accent ? "border-ember" : "border-line"
      }`}
    >
      <div className="flex min-h-[72px] items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            {plan.tagline}
          </p>
          <p className="mt-1 font-display text-2xl text-ink">{plan.name}</p>
        </div>
        {isCurrent ? (
          <span className="shrink-0 rounded-full bg-sageSoft px-3 py-1 text-[12px] font-semibold text-[#42562f]">
            Текущий план
          </span>
        ) : accent ? (
          <span className="shrink-0 rounded-full bg-emberSoft px-3 py-1 text-[12px] font-semibold text-emberStrong">
            Рекомендуем
          </span>
        ) : null}
      </div>

      <div className="mt-3 min-h-[52px]">
        <span className="font-display text-xl text-ink">{plan.price}</span>
        <p className="mt-1 text-[13px] text-muted">{plan.priceSubtitle}</p>
      </div>

      <ul className="mt-4 flex-1 space-y-2">
        {features.map((feature) => (
          <FeatureRow key={feature.label} label={feature.label} value={feature.value} />
        ))}
      </ul>

      {isCurrent ? (
        <button
          type="button"
          disabled
          className="mt-auto flex min-h-11 w-full items-center justify-center rounded-2xl border border-line bg-paper px-5 py-3 text-[15px] font-semibold text-muted"
        >
          Ваш тариф
        </button>
      ) : (
        <a
          href={SUPPORT_CONTACT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-auto flex min-h-11 w-full items-center justify-center rounded-2xl px-5 py-3 text-[15px] font-semibold shadow-warm transition active:scale-[0.98] ${
            accent ? "bg-ink text-paper" : "border border-line bg-paper text-ink hover:bg-emberSoft"
          }`}
        >
          Выбрать тариф
        </a>
      )}
    </section>
  );
}
