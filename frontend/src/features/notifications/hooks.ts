import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { notificationsApi } from "@/features/notifications/api";
import type {
  NotificationChannelCreate,
  NotificationPreferenceItem,
  NotifyTeamRequest,
} from "@/features/notifications/types";

export function useNotificationChannels(teamId: string | null) {
  return useQuery({
    queryKey: ["teams", teamId, "notification-channels"],
    queryFn: () => notificationsApi.listChannels(teamId!),
    enabled: Boolean(teamId),
  });
}

export function useCreateNotificationChannel(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: NotificationChannelCreate) =>
      notificationsApi.createChannel(teamId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["teams", teamId, "notification-channels"],
      });
    },
  });
}

export function useDeleteNotificationChannel(teamId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (channelId: string) => notificationsApi.deleteChannel(teamId, channelId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["teams", teamId, "notification-channels"],
      });
    },
  });
}

export function useNotifyTeam(teamId: string) {
  return useMutation({
    mutationFn: ({ eventId, data }: { eventId: string; data: NotifyTeamRequest }) =>
      notificationsApi.notifyTeam(teamId, eventId, data),
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: ["me", "notification-preferences"],
    queryFn: () => notificationsApi.getPreferences(),
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (items: NotificationPreferenceItem[]) =>
      notificationsApi.updatePreferences({ items }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me", "notification-preferences"] });
    },
  });
}
