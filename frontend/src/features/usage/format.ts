import type { UsageRead } from "@/features/usage/api";

const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  team: "Team",
  pro: "Pro",
};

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
    },
    {
      label: "Модераторы",
      used: usage.moderator_count,
      limit: limits.max_moderators,
      formatValue: (n) => String(n),
    },
  ];
}
