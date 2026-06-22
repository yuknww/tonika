/** Типы каналов команды и личных настроек уведомлений. */

export type NotificationChannelType = "telegram_chat" | "email";

export interface NotificationChannelRead {
  id: string;
  team_id: string;
  type: NotificationChannelType;
  target: string;
  is_enabled: boolean;
  created_at: string;
}

export interface NotificationChannelCreate {
  type: NotificationChannelType;
  target?: string | null;
}

export interface NotificationChannelCreateResponse {
  channel: NotificationChannelRead | null;
  link_code: string | null;
  bot_username: string | null;
  instructions: string | null;
}

export type NotificationPreferenceKind =
  | "unconfirmed_reminder"
  | "day_before"
  | "rehearsal_2h"
  | "review_materials";

export interface NotificationPreferenceRead {
  kind: NotificationPreferenceKind;
  team_id: string | null;
  via_email: boolean;
  via_telegram: boolean;
}

export interface NotificationPreferenceItem {
  kind: NotificationPreferenceKind;
  team_id?: string | null;
  via_email?: boolean;
  via_telegram?: boolean;
}

export interface NotificationPreferenceUpdate {
  items: NotificationPreferenceItem[];
}

export interface NotifyTeamRequest {
  announce_kind?: string | null;
  text?: string | null;
}
