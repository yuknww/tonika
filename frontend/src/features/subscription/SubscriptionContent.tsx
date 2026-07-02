import { useState } from "react";
import { Link } from "react-router-dom";

import { ArrowLeft } from "@/design/icons";
import { BillingToggle } from "@/features/subscription/BillingToggle";
import { PlanCard } from "@/features/subscription/PlanCard";
import { PlanCompareTable } from "@/features/subscription/PlanCompareTable";
import { PLANS, type BillingPeriod, type PlanId } from "@/features/subscription/plans";
import type { UsageRead } from "@/features/usage/api";
import { LegalFooter } from "@/features/legal/LegalFooter";
import { LEGAL_ROUTES } from "@/features/legal/links";

interface SubscriptionContentProps {
  usage: UsageRead | null;
  canManage: boolean;
}

function isPlanId(value: string | null | undefined): value is PlanId {
  return value === "free" || value === "team" || value === "pro";
}

/** Витрина сравнения тарифов. Смена плана пока вне приложения (оплата позже). */
export function SubscriptionContent({ usage, canManage }: SubscriptionContentProps) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const currentPlan = isPlanId(usage?.plan) ? usage.plan : null;

  return (
    <>
      <header className="animate-riseIn flex items-start gap-3">
        <Link
          to="/profile"
          aria-label="Назад в профиль"
          className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-inkSoft shadow-warm transition active:scale-95"
        >
          <ArrowLeft width={18} height={18} />
        </Link>
        <div>
          <h1 className="font-display text-3xl text-ink md:text-4xl">Тарифы</h1>
          <p className="mt-1 text-[15px] text-muted">Сравнение возможностей Tonika</p>
        </div>
      </header>

      <div className="animate-riseIn mt-7 flex justify-center lg:justify-start">
        <BillingToggle period={period} onChange={setPeriod} />
      </div>

      <div className="mt-5 grid items-stretch gap-3 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            isCurrent={plan.id === currentPlan}
            period={period}
            canManage={canManage}
          />
        ))}
      </div>

      <PlanCompareTable currentPlan={currentPlan} />

      <p className="mt-6 text-center text-[13px] text-muted">
        {canManage
          ? "Онлайн-оплата скоро. Пока смена тарифа — через Telegram: напишите нам, и мы подключим план."
          : "Тарифом управляет владелец аккаунта."}
      </p>

      <p className="mt-3 text-center text-[12px] text-muted">
        Оплата тарифов регулируется{" "}
        <Link to={LEGAL_ROUTES.offer} className="underline decoration-muted/40 underline-offset-2">
          публичной офертой
        </Link>{" "}
        и{" "}
        <Link to={LEGAL_ROUTES.refund} className="underline decoration-muted/40 underline-offset-2">
          правилами возврата
        </Link>
        .
      </p>

      <LegalFooter className="mt-8 pb-8" />
    </>
  );
}
