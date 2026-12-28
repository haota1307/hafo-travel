import http from "@/lib/http";

import {
  DepartureNotificationHistorySchema,
  DepartureNotificationPreviewSchema,
  QueuedDepartureNotificationsSchema,
  type PreviewDepartureNotifications,
  type QueueDepartureNotifications,
} from "./departure-notifications.schema";

function notificationPath(departureId: string) {
  return (
    "/departure-operations/" +
    encodeURIComponent(departureId) +
    "/notifications"
  );
}

export const departureNotificationsApi = {
  async preview(
    id: string,
    input: PreviewDepartureNotifications,
    signal: AbortSignal,
  ) {
    const { payload } = await http.post(
      notificationPath(id) + "/preview",
      input,
      { signal },
    );

    return DepartureNotificationPreviewSchema.parse(payload).items;
  },

  async queue(id: string, input: QueueDepartureNotifications) {
    const { payload } = await http.post(notificationPath(id), input);

    return QueuedDepartureNotificationsSchema.parse(payload);
  },

  async list(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(notificationPath(id), {
      signal,
    });

    return DepartureNotificationHistorySchema.parse(payload).items;
  },

  async retry(
    id: string,
    notificationId: string | undefined,
    requestId: string,
  ) {
    const { payload } = await http.post(
      notificationPath(id) +
        (notificationId
          ? "/" + encodeURIComponent(notificationId) + "/retry"
          : "/retry-cancellations"),
      { requestId },
    );

    return QueuedDepartureNotificationsSchema.parse(payload);
  },
};
