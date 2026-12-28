"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { DepartureReader } from "@/features/departures/departures.queries";

import { departureNotificationsApi } from "./departure-notifications.api";
import type {
  PreviewDepartureNotifications,
  QueueDepartureNotifications,
} from "./departure-notifications.schema";
import { departureOperationQueryKeys } from "./departure-operations.queries";

export function useDepartureNotifications(reader: DepartureReader, id: string) {
  return useQuery({
    queryKey: departureOperationQueryKeys.notifications(reader, id),
    queryFn: ({ signal }) => departureNotificationsApi.list(id, signal),
    refetchInterval: ({ state }) =>
      state.data?.some(({ status }) => status === "pending") ? 5000 : false,
  });
}

export function usePreviewDepartureNotifications(
  reader: DepartureReader,
  id: string,
  input: PreviewDepartureNotifications,
) {
  return useQuery({
    queryKey: [
      "departure-operations",
      reader,
      "notification-preview",
      id,
      input,
    ],
    queryFn: ({ signal }) =>
      departureNotificationsApi.preview(id, input, signal),
    placeholderData: keepPreviousData,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function useQueueDepartureNotifications(
  reader: DepartureReader,
  id: string,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: QueueDepartureNotifications) =>
      departureNotificationsApi.queue(id, input),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: departureOperationQueryKeys.notifications(reader, id),
        }),
        client.invalidateQueries({
          queryKey: departureOperationQueryKeys.history(reader, id),
        }),
      ]),
  });
}

export function useRetryDepartureNotification(
  reader: DepartureReader,
  id: string,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({
      notificationId,
      requestId,
    }: {
      notificationId?: string;
      requestId: string;
    }) => departureNotificationsApi.retry(id, notificationId, requestId),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: departureOperationQueryKeys.notifications(reader, id),
        }),
        client.invalidateQueries({
          queryKey: departureOperationQueryKeys.history(reader, id),
        }),
      ]),
  });
}
