import type {
  NotificationChannelCreate,
  NotificationChannelCreateResponse,
  NotificationChannelRead,
  NotificationPreferenceRead,
  NotificationPreferenceUpdate,
  NotifyTeamRequest,
} from "@/features/notifications/types";
import { api } from "@/lib/api";

export const notificationsApi = {
  listChannels: (teamId: string) =>
    api.get<NotificationChannelRead[]>(`/teams/${teamId}/notification-channels`),

  createChannel: (teamId: string, data: NotificationChannelCreate) =>
    api.post<NotificationChannelCreateResponse>(`/teams/${teamId}/notification-channels`, data),

  deleteChannel: (teamId: string, channelId: string) =>
    api.delete<void>(`/teams/${teamId}/notification-channels/${channelId}`),

  notifyTeam: (teamId: string, eventId: string, data: NotifyTeamRequest) =>
    api.post<{ status: string }>(`/teams/${teamId}/events/${eventId}/notify`, data),

  getPreferences: () => api.get<NotificationPreferenceRead[]>("/me/notification-preferences"),

  updatePreferences: (data: NotificationPreferenceUpdate) =>
    api.put<NotificationPreferenceRead[]>("/me/notification-preferences", data),
};
