/**
 * Каталог тарифов для витрины (см. docs/product/monetization.md).
 *
 * Презентационные данные для экрана сравнения. Реальные лимиты — на бэкенде (PLAN_LIMITS).
 * Единая матрица фич: одинаковый список во всех карточках с галочкой/крестиком/значением.
 */

/**
 * Контакт для смены тарифа (оплата пока подключается вручную).
 * TODO: заменить на реальный канал поддержки перед публичным запуском.
 */
export const SUPPORT_CONTACT_URL = "https://t.me/tonika_support";

export type PlanId = "free" | "team" | "pro";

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
  /** Месячная цена, например «490 ₽/мес» или «0 ₽». */
  price: string;
  /** Подпись под ценой — для выравнивания шапок карточек. */
  priceSubtitle: string;
  recommended?: boolean;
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
    price: "0 ₽",
    priceSubtitle: "Бесплатно навсегда",
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "Рабочая команда",
    price: "490 ₽/мес",
    priceSubtitle: "или 4 900 ₽/год",
    recommended: true,
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Большая церковь",
    price: "1 490 ₽/мес",
    priceSubtitle: "или 14 900 ₽/год",
  },
};

export const PLANS: PlanInfo[] = [PLAN_META.free, PLAN_META.team, PLAN_META.pro];

/** Возвращает значения фич для конкретного тарифа в порядке общей матрицы. */
export function getPlanFeatures(planId: PlanId): Array<{ label: string; value: PlanFeatureValue }> {
  return PLAN_FEATURE_ROWS.map((row) => ({
    label: row.label,
    value: row[planId],
  }));
}
