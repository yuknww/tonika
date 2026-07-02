import type { UsageRead } from "@/features/usage/api";

const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  team: "Team",
  pro: "Pro",
};

export type PlanValidityTone = "muted" | "ember" | "claret";

export interface PlanValidityInfo {
  label: string;
  tone: PlanValidityTone;
}

export function formatPlanLabel(plan: string): string {
  return PLAN_LABELS[plan] ?? plan;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 МБ";
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${Math.round(mb)} МБ`;
  return `${(mb / 1024).toFixed(1)} ГБ`;
}

export function usagePercent(used: number, limit: number | null | undefined): number | null {
  if (limit == null || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

export interface UsageMeter {
  label: string;
  used: number;
  limit: number | null | undefined;
  formatValue: (n: number) => string;
  unavailableOnPlan?: boolean;
}

export function buildUsageMeters(usage: UsageRead): UsageMeter[] {
  const { limits } = usage;
  return [
    {
      label: "Участники",
      used: usage.member_count,
      limit: limits.max_members,
      formatValue: (n) => String(n),
    },
    {
      label: "Песни",
      used: usage.song_count,
      limit: limits.max_songs,
      formatValue: (n) => String(n),
    },
    {
      label: "Хранилище",
      used: usage.storage_bytes,
      limit: limits.max_storage_bytes,
      formatValue: formatBytes,
      unavailableOnPlan: limits.max_storage_bytes === 0,
    },
    {
      label: "Модераторы",
      used: usage.moderator_count,
      limit: limits.max_moderators,
      formatValue: (n) => String(n),
      unavailableOnPlan: limits.max_moderators === 0,
    },
  ];
}

function daysUntil(isoDate: string): number {
  const end = new Date(isoDate);
  const now = new Date();
  const diffMs = end.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function formatDateRu(isoDate: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
  }).format(new Date(isoDate));
}

function formatDaysLeft(days: number): string {
  const mod10 = days % 10;
  const mod100 = days % 100;
  if (mod10 === 1 && mod100 !== 11) return `${days} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${days} дня`;
  return `${days} дней`;
}

/** Строка срока действия тарифа для карточки профиля. */
export function formatPlanValidity(usage: UsageRead): PlanValidityInfo {
  if (usage.plan === "free") {
    return { label: "Бесплатно навсегда", tone: "muted" };
  }

  // Платный тариф без даты окончания (например, выставлен вручную в MVP) — не «бесплатно навсегда».
  if (!usage.plan_valid_until) {
    return { label: "Активен · без даты окончания", tone: "muted" };
  }

  const daysLeft = daysUntil(usage.plan_valid_until);
  const dateLabel = formatDateRu(usage.plan_valid_until);

  if (usage.plan_status === "canceled") {
    return {
      label: `Отменён · действует до ${dateLabel}`,
      tone: "claret",
    };
  }

  if (daysLeft < 0 || usage.plan_status === "past_due") {
    return {
      label: `Истёк ${dateLabel}`,
      tone: "claret",
    };
  }

  if (daysLeft <= 7) {
    return {
      label: `Действует до ${dateLabel} · осталось ${formatDaysLeft(daysLeft)}`,
      tone: "ember",
    };
  }

  return {
    label: `Действует до ${dateLabel} · осталось ${formatDaysLeft(daysLeft)}`,
    tone: "muted",
  };
}
