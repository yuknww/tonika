import { useParams } from "react-router-dom";

import { TeamNotificationChannelsContent } from "@/features/notifications/TeamNotificationChannelsContent";

/** Настройки Telegram-канала команды (leader+). */
export function TeamNotificationsSettingsPage() {
  const { teamId } = useParams<{ teamId: string }>();

  if (!teamId) {
    return null;
  }

  return <TeamNotificationChannelsContent teamId={teamId} />;
}
