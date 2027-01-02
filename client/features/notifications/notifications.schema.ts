import { z } from "zod";
import { UserIdSchema } from "@/features/users/users.schema";

export const NotificationPreferencesSchema = z.strictObject({
  toast: z.boolean(),
  sound: z.boolean(),
  newInquiries: z.boolean(),
  newBookings: z.boolean(),
  reminders: z.boolean(),
});

export type NotificationPreferences = z.infer<
  typeof NotificationPreferencesSchema
>;

const NotificationBaseSchema = z.object({
  id: z.uuid(),
  priority: z.enum(["NORMAL", "ATTENTION", "URGENT"]),
  occurredAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
});

const WorkNotificationSchema = NotificationBaseSchema.extend({
  data: z.object({
    name: z.string().min(1),
    workStatus: z.enum(["TRANSFERRED", "PROCESSED"]).optional(),
    workChangedAt: z.iso.datetime().optional(),
    workChangedBy: z.string().optional(),
  }),
});

const CustomerSupportSchema = WorkNotificationSchema.extend({
  type: z.literal("CUSTOMER_SUPPORT_ASSIGNED"),
  target: z.object({ kind: z.literal("CUSTOMER"), id: UserIdSchema }),
});

const InquiryNotificationSchema = WorkNotificationSchema.extend({
  type: z.enum(["INQUIRY_CREATED", "INQUIRY_ASSIGNED", "INQUIRY_FOLLOW_UP"]),
  target: z.object({
    kind: z.literal("INQUIRY"),
    id: z.uuidv4(),
  }),
});

const BookingHeldSchema = NotificationBaseSchema.extend({
  type: z.literal("BOOKING_HELD"),
  target: z.object({
    kind: z.literal("CUSTOMER_BOOKING"),
    id: z.uuidv4(),
  }),
  data: z.object({
    bookingCode: z.string().min(1),
    holdExpiresAt: z.iso.datetime(),
  }),
});

const BookingConfirmedSchema = BookingHeldSchema.extend({
  type: z.enum([
    "BOOKING_CONFIRMED",
    "BOOKING_HOLD_EXPIRED",
    "TOUR_REVIEW_INVITATION",
  ]),
  data: z.object({ bookingCode: z.string().min(1) }),
});

const BookingPaymentSchema = NotificationBaseSchema.extend({
  type: z.enum([
    "BOOKING_DEPOSIT_CONFIRMED",
    "BOOKING_PAID_CONFIRMED",
    "BOOKING_PAID",
    "BOOKING_DEPOSIT",
  ]),
  target: z.object({ kind: z.literal("CUSTOMER_PAYMENT"), id: z.uuidv4() }),
  data: z.object({
    bookingCode: z.string().min(1),
    amountVnd: z.string().regex(/^[1-9]\d*$/),
  }),
});

const AccountSecuritySchema = NotificationBaseSchema.extend({
  type: z.enum(["PASSWORD_CHANGED", "GOOGLE_LINKED"]),
  target: z.object({
    kind: z.literal("ACCOUNT"),
    id: z.string().min(1),
  }),
  data: z.strictObject({}),
});

const PaymentReminderSchema = BookingPaymentSchema.extend({
  type: z.enum([
    "PAYMENT_HOLD_REMINDER",
    "PAYMENT_DEPARTURE_REMINDER",
    "PAYMENT_BALANCE_REMINDER",
  ]),
  data: z.object({
    bookingCode: z.string().min(1),
    deadline: z.iso.datetime(),
  }),
});

const staffBookingSchema = BookingConfirmedSchema.extend({
  type: z.literal("BOOKING_CREATED"),
  target: z.object({ kind: z.literal("BOOKING"), id: z.uuidv4() }),
});

const requestSchema = staffBookingSchema.extend({
  type: z.enum([
    "BOOKING_CANCELLATION_REQUESTED",
    "BOOKING_DEPARTURE_REQUESTED",
  ]),
  target: z.object({
    kind: z.enum(["BOOKING_CANCELLATION", "BOOKING_DEPARTURE"]),
    id: z.uuidv4(),
  }),
  data: WorkNotificationSchema.shape.data
    .omit({ name: true })
    .extend({ bookingCode: z.string().min(1), requestId: z.uuidv4() }),
});

const outcomeSchema = BookingConfirmedSchema.extend({
  type: z.enum([
    "BOOKING_CANCELLATION_REJECTED",
    "BOOKING_CANCELLATION_EXPIRED",
    "BOOKING_DEPARTURE_REJECTED",
    "BOOKING_DEPARTURE_EXPIRED",
  ]),
  data: BookingConfirmedSchema.shape.data.extend({ requestId: z.uuidv4() }),
});

const cancelledSchema = BookingConfirmedSchema.extend({
  type: z.literal("BOOKING_CANCELLED"),
  data: BookingConfirmedSchema.shape.data.extend({
    reason: z.enum([
      "customer_requested",
      "unpaid",
      "departure_cancelled",
      "duplicate",
      "other",
      "hold_expired",
    ]),
  }),
});

const changedSchema = BookingConfirmedSchema.extend({
  type: z.literal("BOOKING_DEPARTURE_CHANGED"),
  data: BookingConfirmedSchema.shape.data.extend({
    departureDate: z.iso.date(),
    priceDifferenceVnd: z.string().regex(/^-?\d+$/),
  }),
});

const sagaAlertSchema = NotificationBaseSchema.extend({
  type: z.literal("SAGA_INTERVENTION_REQUIRED"),
  target: z.object({ kind: z.literal("SAGA"), id: z.uuidv4() }),
  data: z.object({
    step: z.string().min(1),
    action: z.enum(["retry", "verify"]),
  }),
});

const reconciliationSchema = NotificationBaseSchema.extend({
  type: z.literal("TRANSACTION_RECONCILIATION_REQUIRED"),
  target: z.object({ kind: z.literal("TRANSACTION"), id: z.uuidv4() }),
  data: WorkNotificationSchema.shape.data
    .omit({ name: true })
    .extend({ amountVnd: z.string().regex(/^[1-9]\d*$/) }),
});

const refundWorkSchema = staffBookingSchema.extend({
  type: z.literal("REFUND_REQUIRED"),
  target: z.object({ kind: z.literal("BOOKING_REFUND"), id: z.uuidv4() }),
  data: requestSchema.shape.data.omit({ requestId: true }),
});

const refundReceiptSchema = BookingConfirmedSchema.extend({
  type: z.enum(["REFUND_RECORDED", "REFUND_VOIDED"]),
  data: BookingConfirmedSchema.shape.data.extend({
    refundId: z.uuidv4(),
    refundCode: z.string().regex(/^RF-[0-9]+$/),
    amountVnd: z.string().regex(/^[1-9]\d*$/),
  }),
});

const itinerarySchema = BookingConfirmedSchema.extend({
  type: z.literal("DEPARTURE_ITINERARY_CHANGED"),
  target: z.object({ kind: z.literal("CUSTOMER_MEETING"), id: z.uuidv4() }),
});

const meetingSchema = itinerarySchema.extend({
  type: z.enum(["DEPARTURE_REMINDER", "DEPARTURE_MEETING_CHANGED"]),
  data: BookingConfirmedSchema.shape.data.extend({
    meetingDate: z.iso.date(),
    meetingTime: z.string().min(1),
    locationName: z.string().min(1),
    locationNameEn: z.string().optional(),
  }),
});

const assignedDepartureSchema = NotificationBaseSchema.extend({
  type: z.literal("DEPARTURE_ASSIGNED"),
  target: z.object({ kind: z.literal("DEPARTURE"), id: z.uuidv4() }),
  data: WorkNotificationSchema.shape.data
    .omit({ name: true })
    .extend({ departureCode: z.string().min(1) }),
});

const assignedTaskSchema = assignedDepartureSchema.extend({
  type: z.enum([
    "DEPARTURE_TASK_ASSIGNED",
    "DEPARTURE_TASK_UPCOMING",
    "DEPARTURE_TASK_DUE",
    "DEPARTURE_TASK_OVERDUE",
  ]),
  target: z.object({
    kind: z.enum(["DEPARTURE_TASK", "DEPARTURE_FINANCIAL_TASK"]),
    id: z.uuidv4(),
  }),
  data: assignedDepartureSchema.shape.data.extend({
    taskId: z.uuidv4(),
    dueDate: z.iso.date(),
  }),
});

const departureCancelledSchema = BookingConfirmedSchema.extend({
  type: z.literal("DEPARTURE_CANCELLED"),
  target: z.object({
    kind: z.literal("CUSTOMER_DEPARTURE_CANCELLATION"),
    id: z.uuidv4(),
  }),
  data: BookingConfirmedSchema.shape.data.extend({
    departureCode: z.string().min(1),
    departureId: z.uuidv4(),
    outcome: z.enum([
      "hold_cancelled",
      "cancellation_approved",
      "change_requested",
      "awaiting_choice",
    ]),
  }),
});

const cancellationCaseSchema = NotificationBaseSchema.extend({
  type: z.enum([
    "CANCELLATION_CASE_OPENED",
    "CANCELLATION_CASE_ASSIGNED",
    "CANCELLATION_CHANGE_REQUESTED",
    "CANCELLATION_REFUND_REQUESTED",
  ]),
  target: z.object({ kind: z.literal("CANCELLATION_CASE"), id: z.uuidv4() }),
  data: requestSchema.shape.data
    .omit({ requestId: true })
    .extend({ bookingId: z.uuidv4() }),
});

export const NotificationSchema = z.discriminatedUnion("type", [
  sagaAlertSchema,
  NotificationBaseSchema.extend({
    type: z.literal("PAYMENT_ADJUSTMENT_REQUIRED"),
    target: z.object({ kind: z.literal("BOOKING_ADJUSTMENT"), id: z.uuidv4() }),
    data: z.object({ bookingCode: z.string().min(1) }),
  }),
  reconciliationSchema,
  refundWorkSchema,
  refundReceiptSchema,
  itinerarySchema,
  meetingSchema,
  assignedDepartureSchema,
  assignedTaskSchema,
  departureCancelledSchema,
  cancellationCaseSchema,
  staffBookingSchema,
  requestSchema,
  outcomeSchema,
  cancelledSchema,
  changedSchema,
  PaymentReminderSchema,
  CustomerSupportSchema,
  InquiryNotificationSchema,
  BookingHeldSchema,
  BookingConfirmedSchema,
  BookingPaymentSchema,
  AccountSecuritySchema,
]);

export type NotificationItem = z.infer<typeof NotificationSchema>;

export const NotificationListParamsSchema = z.object({
  page: z.int().positive().optional(),
  limit: z.int().min(1).max(100).optional(),
  status: z.enum(["read", "unread"]).optional(),
  type: z.string().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export type NotificationListParams = z.infer<
  typeof NotificationListParamsSchema
>;

export const NotificationCountSchema = z.object({
  unreadCount: z.int().nonnegative(),
});

export const NotificationsSchema = NotificationCountSchema.extend({
  items: z.array(NotificationSchema),
  total: z.int().nonnegative(),
});
