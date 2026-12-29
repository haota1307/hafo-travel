import http from "@/lib/http";
import {
  NotificationCountSchema,
  NotificationPreferencesSchema,
  type NotificationPreferences,
  NotificationListParamsSchema,
  type NotificationListParams,
  NotificationsSchema,
} from "./notifications.schema";

const notificationsPath = "/notifications";

export const notificationsApi = {
  async preferences(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      notificationsPath + "/preferences",
      { signal },
    );

    return NotificationPreferencesSchema.parse(payload);
  },

  async savePreferences(input: NotificationPreferences) {
    const { payload } = await http.put(
      notificationsPath + "/preferences",
      NotificationPreferencesSchema.parse(input),
    );

    return NotificationPreferencesSchema.parse(payload);
  },

  async list(input: NotificationListParams, signal: AbortSignal) {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(
      NotificationListParamsSchema.parse(input),
    )) {
      if (value !== undefined) {
        params.set(key, String(value));
      }
    }

    const path = params.size
      ? `${notificationsPath}?${params}`
      : notificationsPath;
    const { payload } = await http.getAuthenticated(path, {
      signal,
    });

    return NotificationsSchema.parse(payload);
  },

  async update(
    input:
      | { action: "read" | "unread" | "delete"; id: string }
      | { action: "readAll" | "deleteRead" },
  ) {
    const path =
      "id" in input
        ? `${notificationsPath}/${encodeURIComponent(input.id)}`
        : `${notificationsPath}/read`;
    const { payload } =
      input.action === "delete" || input.action === "deleteRead"
        ? await http.delete(path)
        : input.action === "readAll"
          ? await http.patch(path)
          : await http.patch(`${path}/read`, { read: input.action === "read" });

    return NotificationCountSchema.parse(payload);
  },
};
