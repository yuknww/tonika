import { Check } from "@/design/icons";
import {
  formatPlanPrice,
  SUPPORT_CONTACT_URL,
  type BillingPeriod,
  type PlanInfo,
} from "@/features/subscription/plans";

interface PlanCardProps {
  plan: PlanInfo;
  isCurrent: boolean;
  period: BillingPeriod;
  canManage: boolean;
}

/** Компактная карточка тарифа на витрине (Warm Wax). */
export function PlanCard({ plan, isCurrent, period, canManage }: PlanCardProps) {
  const accent = plan.recommended;
  const price = formatPlanPrice(plan, period);

  return (
    <section
      className={`animate-riseIn flex h-full flex-col rounded-4xl border bg-card p-5 shadow-warm ${
        accent ? "border-ember" : "border-line"
      }`}
    >
      <div className="flex min-h-[56px] items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            {plan.tagline}
          </p>
          <p className="mt-1 font-display text-2xl text-ink">{plan.name}</p>
        </div>
        {isCurrent ? (
          <span className="shrink-0 rounded-full bg-sageSoft px-3 py-1 text-[12px] font-semibold text-[#42562f]">
            Текущий
          </span>
        ) : accent ? (
          <span className="shrink-0 rounded-full bg-emberSoft px-3 py-1 text-[12px] font-semibold text-emberStrong">
            Рекомендуем
          </span>
        ) : null}
      </div>

      <div className="mt-3 min-h-[52px]">
        <span className="font-display text-xl text-ink">{price.main}</span>
        <p className="mt-1 text-[13px] text-muted">{price.subtitle}</p>
      </div>

      <ul className="mt-4 flex-1 space-y-2">
        {plan.diffHighlights.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-[14px] text-ink">
            <span className="mt-0.5 shrink-0 text-sage">
              <Check width={16} height={16} strokeWidth={2.4} />
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5">
        {isCurrent ? (
          <div className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-paper px-5 py-3 text-[15px] font-semibold text-ink">
            <Check width={16} height={16} strokeWidth={2.4} />
            Ваш текущий тариф
          </div>
        ) : canManage ? (
          <>
            <a
              href={SUPPORT_CONTACT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex min-h-11 w-full items-center justify-center rounded-2xl px-5 py-3 text-[15px] font-semibold shadow-warm transition active:scale-[0.98] ${
                accent ? "bg-ink text-paper" : "border border-line bg-paper text-ink hover:bg-emberSoft"
              }`}
            >
              Перейти на {plan.name}
            </a>
            <p className="mt-2 text-center text-[12px] text-muted">
              Напишите нам в Telegram — подключим план
            </p>
          </>
        ) : (
          <p className="text-center text-[13px] text-muted">
            Тарифом управляет владелец аккаунта
          </p>
        )}
      </div>
    </section>
  );
}
