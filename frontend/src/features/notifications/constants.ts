import type { NotificationPreferenceKind } from "@/features/notifications/types";

export interface PreferenceKindMeta {
  kind: NotificationPreferenceKind;
  label: string;
  description: string;
}

/** Типы уведомлений, которыми участник управляет в настройках (см. notifications.md). */
export const NOTIFICATION_PREFERENCE_KINDS: PreferenceKindMeta[] = [
  {
    kind: "day_before",
    label: "За день до служения",
    description: "Напоминание накануне служения с деталями и временем.",
  },
  {
    kind: "rehearsal_2h",
    label: "За 2 часа до репетиции или саундчека",
    description: "Если репетиции нет — напоминание перед саундчеком.",
  },
  {
    kind: "unconfirmed_reminder",
    label: "Если не ответил на назначение",
    description: "Напоминание подтвердить участие, пока статус «нет ответа».",
  },
  {
    kind: "review_materials",
    label: "Разборы и материалы",
    description: "Что посмотреть или разобрать перед служением.",
  },
];

export const DEFAULT_PREFERENCE_CHANNELS = {
  via_telegram: true,
  via_email: false,
} as const;

export function channelTypeLabel(type: string): string {
  if (type === "telegram_chat") return "Telegram-чат";
  if (type === "email") return "Email";
  return type;
}
