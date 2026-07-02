/**
 * Каталог тарифов для витрины (см. docs/product/monetization.md).
 */

/** Контакт для смены тарифа (оплата пока подключается вручную). */
export const SUPPORT_CONTACT_URL = "https://t.me/tonika_support";

export type PlanId = "free" | "team" | "pro";
export type BillingPeriod = "monthly" | "yearly";

/** Значение фичи: строка (галочка + текст), true (галочка), false (крестик). */
export type PlanFeatureValue = string | boolean;

export interface PlanFeatureRow {
  label: string;
  free: PlanFeatureValue;
  team: PlanFeatureValue;
  pro: PlanFeatureValue;
}

export interface PlanInfo {
  id: PlanId;
  name: string;
  tagline: string;
  priceMonthly: number;
  priceYearly: number;
  recommended?: boolean;
  diffHighlights: string[];
}

/** Общий список возможностей — один порядок во всех тарифах. */
export const PLAN_FEATURE_ROWS: PlanFeatureRow[] = [
  { label: "Команды", free: "1", team: "1", pro: "до 15" },
  { label: "Участники", free: "до 7", team: "до 15", pro: "без лимита" },
  { label: "Песни", free: "до 15", team: "без лимита", pro: "без лимита" },
  { label: "Файлы (PDF, аудио)", free: false, team: "5 ГБ", pro: "20 ГБ" },
  { label: "Модераторы (со-лидеры)", free: false, team: "1", pro: "без лимита" },
  { label: "Live mode", free: true, team: true, pro: true },
  { label: "Telegram-уведомления", free: true, team: true, pro: true },
  { label: "Email-уведомления", free: false, team: true, pro: true },
  { label: "AI-распознавание песен (фото, PDF, Word)", free: false, team: true, pro: true },
  { label: "Кастомные функции и роли", free: false, team: true, pro: true },
  { label: "Серии повторяющихся служений", free: false, team: true, pro: true },
  { label: "Перенос песен между командами", free: false, team: true, pro: true },
  {
    label: "История служений",
    free: "последние 3",
    team: "полная",
    pro: "полная + экспорт",
  },
  { label: "Приоритетная поддержка", free: false, team: false, pro: true },
];

export const PLAN_META: Record<PlanId, PlanInfo> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Попробовать",
    priceMonthly: 0,
    priceYearly: 0,
    diffHighlights: [
      "1 команда, до 7 участников",
      "До 15 песен",
      "Live mode и Telegram-уведомления",
      "История последних 3 служений",
    ],
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "Рабочая команда",
    priceMonthly: 490,
    priceYearly: 4900,
    recommended: true,
    diffHighlights: [
      "Всё из Free, плюс:",
      "Песни без лимита",
      "5 ГБ файлов и 1 модератор",
      "Серии служений и email-уведомления",
      "Полная история служений",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Большая церковь",
    priceMonthly: 1490,
    priceYearly: 14900,
    diffHighlights: [
      "Всё из Team, плюс:",
      "До 15 команд",
      "Участники и модераторы без лимита",
      "20 ГБ файлов",
      "Экспорт истории и приоритетная поддержка",
    ],
  },
};

export const PLANS: PlanInfo[] = [PLAN_META.free, PLAN_META.team, PLAN_META.pro];

const RUB_FORMAT = new Intl.NumberFormat("ru-RU");

export function formatRub(amount: number): string {
  return `${RUB_FORMAT.format(amount)} ₽`;
}

/** Скидка годового тарифа относительно 12 месяцев (округление до целых). */
export function yearlyDiscountPercent(plan: PlanInfo): number {
  if (plan.priceMonthly <= 0) return 0;
  const fullYear = plan.priceMonthly * 12;
  return Math.round((1 - plan.priceYearly / fullYear) * 100);
}

export function formatPlanPrice(plan: PlanInfo, period: BillingPeriod): {
  main: string;
  subtitle: string;
} {
  if (plan.priceMonthly === 0) {
    return { main: "0 ₽", subtitle: "Бесплатно навсегда" };
  }

  if (period === "monthly") {
    return {
      main: `${formatRub(plan.priceMonthly)}/мес`,
      subtitle: `или ${formatRub(plan.priceYearly)}/год`,
    };
  }

  const monthlyEquivalent = Math.round(plan.priceYearly / 12);
  return {
    main: `${formatRub(plan.priceYearly)}/год`,
    subtitle: `~${formatRub(monthlyEquivalent)}/мес`,
  };
}

/** Возвращает значения фич для конкретного тарифа в порядке общей матрицы. */
export function getPlanFeatures(planId: PlanId): Array<{ label: string; value: PlanFeatureValue }> {
  return PLAN_FEATURE_ROWS.map((row) => ({
    label: row.label,
    value: row[planId],
  }));
}

/** Максимальная скидка среди платных тарифов — для бейджа переключателя. */
export function maxYearlyDiscountPercent(): number {
  return Math.max(...PLANS.map((plan) => yearlyDiscountPercent(plan)));
}
