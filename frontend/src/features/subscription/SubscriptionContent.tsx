import { Link } from "react-router-dom";

import { ArrowLeft } from "@/design/icons";
import { PlanCard } from "@/features/subscription/PlanCard";
import { PLANS } from "@/features/subscription/plans";
import { LegalFooter } from "@/features/legal/LegalFooter";
import { LEGAL_ROUTES } from "@/features/legal/links";

interface SubscriptionContentProps {
  /** Текущий тариф команды (из usage). Null — если команда не выбрана. */
  currentPlan: string | null;
  /** Может ли текущий пользователь управлять тарифом (владелец аккаунта). */
  canManage: boolean;
}

/** Витрина сравнения тарифов. Смена плана пока вне приложения (оплата позже). */
export function SubscriptionContent({ currentPlan, canManage }: SubscriptionContentProps) {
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

      <div className="mt-7 grid items-stretch gap-3 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} isCurrent={plan.id === currentPlan} />
        ))}
      </div>

      <p className="mt-6 text-center text-[13px] text-muted">
        {canManage
          ? "Онлайн-оплата скоро. Пока смена тарифа — по кнопке «Выбрать тариф»: напишите нам, и мы подключим план."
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
