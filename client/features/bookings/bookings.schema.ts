import { z } from "zod";

import { DepartureAttendanceStatusSchema } from "@/features/departure-operations/departure-attendance.schema";
import { DepartureOperationStatusSchema } from "@/features/departure-operations/departure-operations.schema";
import { DepartureMeetingSchema } from "@/features/departure-operations/departure-meeting.schema";

export const bookingHistorySchema = z.object({
  id: z.string(),
  action: z.string(),
  actorUserId: z.string(),
  createdAt: z.iso.datetime(),
  beforeJson: z.string().optional(),
  afterJson: z.string(),
});

export type BookingHistoryEntry = z.infer<typeof bookingHistorySchema>;

const ageRules = z.object({ childMinAge: z.number(), adultMinAge: z.number() });

export const passengerGroups = ["adult", "child", "infant"] as const;

export const passengerSchema = z.object({
  id: z.uuidv4().optional(),
  name: z.string().trim().min(1).max(200),
  ageGroup: z.enum(passengerGroups),
  dateOfBirth: z.union([z.iso.date(), z.literal("")]).optional(),
  gender: z.enum(["male", "female", "other", ""]).optional(),
  phoneNumber: z.string().trim().max(40).optional(),
  note: z.string().trim().max(5000).optional(),
});

export const bookingPassengerDetailSchema = passengerSchema.extend({
  attendanceStatus: DepartureAttendanceStatusSchema.optional(),
});

export type BookingPassenger = z.infer<typeof passengerSchema>;

export function passengerChanged(
  original: BookingPassenger,
  current: BookingPassenger,
) {
  return (
    original.id !== current.id ||
    original.name !== current.name ||
    original.ageGroup !== current.ageGroup ||
    (original.dateOfBirth ?? "") !== (current.dateOfBirth ?? "") ||
    (original.gender ?? "") !== (current.gender ?? "") ||
    (original.phoneNumber ?? "") !== (current.phoneNumber ?? "") ||
    (original.note ?? "") !== (current.note ?? "")
  );
}

export const bookingCustomerRequestSchema = z.object({
  proposedDepartureId: z.string().uuid().optional(),
  proposedDepartureDate: z.iso.date().optional(),
  proposedTotalVnd: z.number().optional(),
  priceDifferenceVnd: z.number().optional(),
  id: z.uuidv4(),
  type: z.enum(["cancellation", "departure_change"]),
  status: z.enum(["pending", "withdrawn", "approved", "rejected", "expired"]),
  reason: z.string(),
  createdAt: z.iso.datetime(),
  expiresOn: z.iso.date(),
  preserved: z.boolean().optional(),
  resolvedAt: z.iso.datetime().optional(),
  resolutionReason: z.string().optional(),
});

export type BookingCustomerRequest = z.infer<
  typeof bookingCustomerRequestSchema
>;

export const resolveBookingRequestSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(1).max(5000),
});

export type ResolveBookingRequestInput = z.infer<
  typeof resolveBookingRequestSchema
>;

export const bookingSchema = z.object({
  passengers: z.array(bookingPassengerDetailSchema).default([]),
  id: z.string(),
  code: z.string(),
  customerUserId: z.string().optional(),
  inquiryId: z.string().optional(),
  name: z.string(),
  email: z.string().nullish(),
  phoneNumber: z.string().nullish(),
  departureId: z.string(),
  departureCode: z.string(),
  meeting: DepartureMeetingSchema.nullish(),
  departureOperationStatus: DepartureOperationStatusSchema.optional(),
  tourId: z.string(),
  tourTitle: z.string(),
  departureDate: z.string(),
  adultCount: z.number(),
  childCount: z.number(),
  infantCount: z.number(),
  adultPriceVnd: z.number(),
  childPriceVnd: z.number().nullish(),
  infantPriceVnd: z.number().nullish(),
  totalVnd: z.number(),
  paymentStatus: z
    .enum(["not_required", "unpaid", "partial", "paid", "overpaid"])
    .optional(),
  paidVnd: z.number().optional(),
  refundedVnd: z.number().optional(),
  retainedVnd: z.number().optional(),
  remainingVnd: z.number().optional(),
  refundableVnd: z.number().optional(),
  refundStatus: z
    .enum(["not_refunded", "partially_refunded", "fully_refunded"])
    .optional(),
  discountVnd: z.number().optional(),
  surchargeVnd: z.number().optional(),
  discountReason: z.string().optional(),
  surchargeReason: z.string().optional(),
  guestAgeRules: ageRules,
  status: z.enum(["pending", "confirmed", "cancelled"]),
  holdExpiresAt: z.string(),
  note: z.string().nullish(),
  createdAt: z.string(),
  createdBy: z.string(),
  confirmedBy: z.string().nullish(),
  confirmedAt: z.string().nullish(),
  confirmationNote: z.string().nullish(),
  cancellationReason: z.string().nullish(),
  cancellationNote: z.string().nullish(),
  cancelledBy: z.string().nullish(),
  cancelledAt: z.string().nullish(),
  customerRequest: bookingCustomerRequestSchema.optional(),
  requestHistory: z
    .object({ items: z.array(bookingCustomerRequestSchema) })
    .nullish(),
});

export const departureSchema = z.object({
  tourSlug: z.string(),
  id: z.string(),
  code: z.string(),
  tourId: z.string(),
  tourTitle: z.string(),
  departureDate: z.string(),
  capacity: z.number(),
  priceVnd: z.number(),
  childPriceVnd: z.number().nullish(),
  infantPriceVnd: z.number().nullish(),
  heldSeats: z.number(),
  confirmedSeats: z.number(),
  remainingSeats: z.number(),
  guestAgeRules: ageRules,
});

export const writeSchema = z
  .object({
    discountVnd: z.int().min(0).optional(),
    surchargeVnd: z.int().min(0).optional(),
    discountReason: z.string().trim().max(5000).optional(),
    surchargeReason: z.string().trim().max(5000).optional(),
    passengers: z.array(passengerSchema).optional(),

    customerUserId: z.string().optional(),
    inquiryId: z.string().optional(),
    name: z.string().trim().min(1),
    email: z
      .string()
      .trim()
      .pipe(z.union([z.email(), z.literal("")])),
    phoneNumber: z.string().trim(),
    departureId: z.string().min(1),
    adultCount: z.int().min(1),
    childCount: z.int().min(0),
    infantCount: z.int().min(0),
    holdExpiresAt: z.string().optional(),
    note: z.string(),
  })
  .refine((value) => Boolean(value.email || value.phoneNumber), {
    path: ["phoneNumber"],
    message: "contact",
  });

export type Booking = z.infer<typeof bookingSchema>;

export const cancelBookingSchema = z.object({
  reason: z.enum([
    "customer_requested",
    "unpaid",
    "departure_cancelled",
    "duplicate",
    "other",
  ]),
  note: z.string().trim().max(5000),
  expectedPaidVnd: z.int().nonnegative().optional(),
});

export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;

export type WriteBooking = z.infer<typeof writeSchema>;

export type BookingDeparture = z.infer<typeof departureSchema>;

export const bookingListSortSchema = z.object({
  sortBy: z.enum([
    "code",
    "name",
    "tourTitle",
    "departureDate",
    "guests",
    "totalVnd",
    "status",
    "paymentStatus",
    "createdAt",
    "holdExpiresAt",
    "createdBy",
  ]),
  sortOrder: z.enum(["asc", "desc"]),
});

export const bookingFiltersSchema = z.object({
  status: z.enum(["pending", "confirmed", "cancelled", "expiring"]).optional(),
  paymentStatus: bookingSchema.shape.paymentStatus,
  refundStatus: bookingSchema.shape.refundStatus,
  tourId: z.uuid().optional(),
  createdFrom: z.iso.date().optional(),
  createdTo: z.iso.date().optional(),
  departureFrom: z.iso.date().optional(),
  departureTo: z.iso.date().optional(),
  customerRequest: z.literal("pending").optional(),
});

export type BookingFilters = z.infer<typeof bookingFiltersSchema> &
  Partial<z.infer<typeof bookingListSortSchema>>;

export function passengerAgeGroup(
  birth: string,
  {
    departureDate,
    guestAgeRules,
  }: Pick<Booking, "departureDate" | "guestAgeRules">,
): BookingPassenger["ageGroup"] {
  const age =
    Number(departureDate.slice(0, 4)) -
    Number(birth.slice(0, 4)) -
    (departureDate.slice(5) < birth.slice(5) ? 1 : 0);

  if (age < guestAgeRules.childMinAge) {
    return "infant";
  }

  return age < guestAgeRules.adultMinAge ? "child" : "adult";
}

export function remainingPassengerSlots(
  passengers: BookingPassenger[],
  booking: Pick<Booking, "adultCount" | "childCount" | "infantCount">,
) {
  const remaining = {
    adult: booking.adultCount,
    child: booking.childCount,
    infant: booking.infantCount,
  };

  for (const { ageGroup } of passengers) {
    remaining[ageGroup] -= 1;
  }

  return remaining;
}

export function exceededPassengerGroup(
  passengers: BookingPassenger[],
  booking: Pick<Booking, "adultCount" | "childCount" | "infantCount">,
) {
  const remaining = remainingPassengerSlots(passengers, booking);

  return passengerGroups.find((group) => remaining[group] < 0);
}

export function validPassengers(
  passengers: BookingPassenger[],
  booking: Pick<
    Booking,
    | "adultCount"
    | "childCount"
    | "infantCount"
    | "departureDate"
    | "guestAgeRules"
  >,
) {
  if (
    !z.array(passengerSchema).safeParse(passengers).success ||
    exceededPassengerGroup(passengers, booking)
  ) {
    return false;
  }

  return passengers.every((passenger) => {
    if (!passenger.dateOfBirth) {
      return true;
    }
    if (passenger.dateOfBirth > booking.departureDate) {
      return false;
    }

    return (
      passengerAgeGroup(passenger.dateOfBirth, booking) === passenger.ageGroup
    );
  });
}

export const contactSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    email: z
      .string()
      .trim()
      .pipe(z.union([z.email(), z.literal("")])),
    phoneNumber: z.string().trim().max(40),
    note: z.string().max(5000),
  })
  .refine((value) => Boolean(value.email || value.phoneNumber), {
    path: ["phoneNumber"],
    message: "contact",
  });

export type BookingContact = z.infer<typeof contactSchema>;

export const customerSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  phoneNumber: z.string().optional(),
});

export type BookingCustomer = z.infer<typeof customerSchema>;

export type BookingCountsInput = Pick<
  Booking,
  "adultCount" | "childCount" | "infantCount"
> & { reason?: string };

export const changeBookingDepartureSchema = z.object({
  sourceDepartureId: z.string().uuid().optional(),
  expectedTotalVnd: z.number().int().nonnegative().optional(),
  expectedDepartureDate: z.string().optional(),
  supportDiscountVnd: z.number().int().nonnegative().optional(),
  departureId: z.string().uuid(),
  reason: z.string().trim().max(5000).optional(),
});

export type ChangeBookingDepartureInput = z.infer<
  typeof changeBookingDepartureSchema
>;
