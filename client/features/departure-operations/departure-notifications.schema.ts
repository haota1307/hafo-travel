import { z } from "zod";

const DepartureNotificationKindSchema = z.enum([
  "manual_reminder",
  "automatic_reminder",
  "meeting_change",
  "missing_passengers",
  "thank_you",
  "departure_cancelled",
]);

const DepartureNotificationPreviewItemSchema = z.object({
  bookingId: z.uuidv4(),
  bookingCode: z.string(),
  contactName: z.string(),
  contactPhone: z.string().optional(),
  recipient: z.string().optional(),
  state: z.enum(["ready", "missing_email", "duplicate"]),
  subject: z.string(),
  text: z.string(),
  previewKey: z.string().regex(/^[a-f0-9]{64}$/),
});

export const DepartureNotificationPreviewSchema = z.object({
  items: z.array(DepartureNotificationPreviewItemSchema),
});

export const DepartureNotificationHistorySchema = z.object({
  items: z.array(
    z.object({
      id: z.uuidv4(),
      bookingCode: z.string(),
      kind: DepartureNotificationKindSchema,
      recipient: z.string(),
      actorUserId: z.string().optional(),
      requestedAt: z.iso.datetime(),
      completedAt: z.iso.datetime().optional(),
      status: z.enum(["pending", "sent", "failed", "cancelled"]),
      canRetry: z.boolean(),
    }),
  ),
});

export const QueuedDepartureNotificationsSchema = z.object({
  queued: z.int().nonnegative(),
});

export const DepartureNotificationHistoryDetailsSchema = z.object({
  bookingCode: z.string(),
  kind: DepartureNotificationKindSchema.optional(),
});

export type DepartureNotificationPreviewItem = z.infer<
  typeof DepartureNotificationPreviewItemSchema
>;

export type ManualDepartureNotificationKind = Exclude<
  z.infer<typeof DepartureNotificationKindSchema>,
  "automatic_reminder" | "departure_cancelled" | "thank_you"
>;

export type PreviewDepartureNotifications = {
  kind: ManualDepartureNotificationKind;
  note: string;
};

export type QueueDepartureNotifications = PreviewDepartureNotifications & {
  requestId: string;
  selections: (Pick<
    DepartureNotificationPreviewItem,
    "bookingId" | "previewKey"
  > & {
    subject?: string;
    text?: string;
  })[];
};
