import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationsApi } from "./notifications.api";
import type { NotificationListParams } from "./notifications.schema";

export const notificationQueryKeys = {
  list: (userId: string) => ["notifications", userId] as const,
  preferences: (userId: string) =>
    ["notifications", userId, "preferences"] as const,
};

export function useNotificationPreferences(userId: string) {
  return useQuery({
    queryKey: notificationQueryKeys.preferences(userId),
    queryFn: ({ signal }) => notificationsApi.preferences(signal),
    gcTime: 0,
    staleTime: 30000,
    retry: false,
  });
}

export function useSaveNotificationPreferences(userId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: notificationsApi.savePreferences,
    onSuccess: (preferences) => {
      client.setQueryData(
        notificationQueryKeys.preferences(userId),
        preferences,
      );
    },
  });
}

export function useNotifications(
  userId: string,
  params: NotificationListParams = {},
) {
  return useQuery({
    queryKey: [...notificationQueryKeys.list(userId), params],
    queryFn: ({ signal }) => notificationsApi.list(params, signal),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useUpdateNotificationHistory(userId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: notificationsApi.update,
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: notificationQueryKeys.list(userId),
      });
    },
  });
}
