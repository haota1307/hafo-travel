import { z } from "zod";
import {
  bookingCustomerRequestSchema,
  passengerSchema,
} from "@/features/bookings/bookings.schema";
import { DepartureMeetingSchema } from "@/features/departure-operations/departure-meeting.schema";
import { ReviewStatusSchema } from "@/features/reviews/reviews.schema";
import { TourImageSchema } from "@/features/tours/tours.schema";
import type { BookingSelection } from "./booking-selection";

export const CustomerBookingCancellationReasonSchema = z.enum([
  "customer_requested",
  "duplicate",
  "other",
]);

export type CustomerBookingCancellationReason = z.infer<
  typeof CustomerBookingCancellationReasonSchema
>;

export const CustomerBookingsTabSchema = z.enum([
  "all",
  "pending",
  "upcoming",
  "gathering",
  "in_progress",
  "completed",
  "cancelled",
]);

export const CustomerBookingCardSchema = z.object({
  id: z.uuidv4(),
  code: z.string(),
  tourTitle: z.string(),
  departureId: z.uuid().optional(),
  departureDate: z.iso.date(),
  guestCount: z.int().positive(),
  totalVnd: z.int().nonnegative(),
  status: z.enum(["pending", "confirmed", "cancelled"]),
  image: TourImageSchema.nullish(),
  canReview: z.boolean().optional(),
  tripPhase: z
    .enum(["upcoming", "gathering", "in_progress", "completed"])
    .optional(),
});

export const CustomerBookingsSchema = z.object({
  items: z.array(CustomerBookingCardSchema),
});

const amount = z.int().nonnegative();

export const CustomerBookingPassengersSchema = z.object({
  passengers: z.array(passengerSchema),
});

export const TourReviewInputSchema = z.object({
  rating: z.int().min(1).max(5),
  comment: z.string().refine((text) => Array.from(text).length <= 2000),
});

export type TourReviewInput = z.infer<typeof TourReviewInputSchema>;

export const CustomerTourReviewSchema = TourReviewInputSchema.extend({
  images: z
    .array(
      z.object({ mediaId: z.uuidv4(), url: z.url({ protocol: /^https$/ }) }),
    )
    .max(5)
    .default([]),
  id: z.uuid(),
  status: ReviewStatusSchema,
  suspended: z.boolean().optional(),
  moderationReason: z.string().optional(),
  createdAt: z.iso.datetime(),
});

export const CustomerBookingDetailSchema = CustomerBookingCardSchema.pick({
  id: true,
  code: true,
  tourTitle: true,
  departureId: true,
  departureDate: true,
  totalVnd: true,
  status: true,
  tripPhase: true,
  canReview: true,
}).extend({
  review: CustomerTourReviewSchema.nullish(),
  endDate: z.iso.date().optional(),
  holdExpiresAt: z.iso.datetime().optional(),
  name: z.string(),
  email: z.string().optional(),
  phoneNumber: z.string().optional(),
  adultCount: z.int().positive(),
  childCount: z.int().nonnegative(),
  infantCount: z.int().nonnegative(),
  adultPriceVnd: amount,
  childPriceVnd: amount.optional(),
  infantPriceVnd: amount.optional(),
  discountVnd: amount.optional(),
  surchargeVnd: amount.optional(),
  paidVnd: amount,
  refundedVnd: amount,
  refundStatus: z.enum([
    "not_refunded",
    "partially_refunded",
    "fully_refunded",
  ]),
  refunds: z.array(
    z.object({
      code: z.string().min(1),
      amountVnd: amount,
      occurredAt: z.iso.datetime(),
      method: z.enum(["cash", "transfer"]),
    }),
  ),
  remainingVnd: amount,
  transferNeedsReview: z.boolean().optional(),
  paymentStatus: z.enum([
    "not_required",
    "unpaid",
    "partial",
    "paid",
    "overpaid",
  ]),
  canEditDetails: z.boolean(),
  canEditPassengers: z.boolean(),
  departureCancellation: z.string().optional(),
  rebookRequired: z.boolean().optional(),
  canRequestCancellation: z.boolean().optional(),
  canRequestDepartureChange: z.boolean().optional(),
  customerRequest: bookingCustomerRequestSchema.optional(),
  passengers: CustomerBookingPassengersSchema.shape.passengers,
  itinerary: z.array(z.object({ title: z.string(), description: z.string() })),
  meeting: DepartureMeetingSchema.nullish(),
  payments: z.array(
    z.object({
      paymentType: z.enum(["deposit", "full", "supplement"]),
      amountVnd: amount,
    }),
  ),
  history: z.array(
    z.object({
      action: z.enum([
        "created",
        "confirmed",
        "cancelled",
        "expired",
        "departure_changed",
        "contact_updated",
        "passengers_updated",
      ]),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export type CustomerBookingsTab = z.infer<typeof CustomerBookingsTabSchema>;

export type CustomerBookingCard = z.infer<typeof CustomerBookingCardSchema>;

export type CustomerBookingDetail = z.infer<typeof CustomerBookingDetailSchema>;

export const CustomerBookingContactSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().pipe(z.email().max(254)),
  phoneNumber: z.string().trim().min(1).max(40),
});

export const BookingContactSchema = CustomerBookingContactSchema.extend({
  note: z.string().trim().max(5000),
});

export type CustomerBookingEdit =
  | { section: "contact"; input: z.infer<typeof CustomerBookingContactSchema> }
  | {
      section: "passengers";
      input: z.infer<typeof CustomerBookingPassengersSchema>;
    };

export type CreateCustomerBooking = BookingSelection &
  z.infer<typeof BookingContactSchema> & {
    paymentChoice?: CustomerBookingPaymentChoice;
    expectedAdultPriceVnd: number;
    expectedChildPriceVnd?: number;
    expectedInfantPriceVnd?: number;
    allowAdditionalBooking?: boolean;
  };

const CustomerBookingCreationSummarySchema = z.object({
  id: z.uuidv4(),
  code: z.string().min(1),
  status: z.enum(["pending", "confirmed", "cancelled"]),
  totalVnd: z.int().nonnegative(),
  holdExpiresAt: z.iso.datetime(),
});

export type CustomerBookingCreationSummary = z.infer<
  typeof CustomerBookingCreationSummarySchema
>;

export type CustomerBookingPaymentChoice = "deposit" | "full";

export const CustomerBookingPaymentSchema = z.object({
  transferNeedsReview: z.boolean().optional(),
  booking: CustomerBookingCreationSummarySchema.extend({
    tourTitle: z.string().min(1),
    departureDate: z.iso.date(),
    remainingVnd: z.int().nonnegative(),
  }),
  payment: z.object({
    id: z.uuid(),
    code: z.string().min(1),
    status: z.enum([
      "PENDING",
      "PROCESSING",
      "SUCCEEDED",
      "EXPIRED",
      "CANCELLED",
    ]),
    amountVnd: z.int().positive(),
    expiresAt: z.iso.datetime(),
    transfer: z
      .object({
        bankCode: z.string().min(1),
        accountNumber: z.string().min(1),
        accountName: z.string().min(1),
        content: z.string().min(1),
      })
      .nullish()
      .transform((transfer) => transfer ?? undefined),
  }),
});

export type CustomerBookingPayment = z.infer<
  typeof CustomerBookingPaymentSchema
>;

export function isBookingPaymentInProgress(
  status?: CustomerBookingPayment["payment"]["status"],
) {
  return status === "PENDING" || status === "PROCESSING";
}

export const CurrentCustomerBookingPaymentSchema =
  CustomerBookingPaymentSchema.extend({
    payment: CustomerBookingPaymentSchema.shape.payment
      .nullish()
      .transform((payment) => payment ?? undefined),
    paymentNotice: z.enum(["contactSupport", "updatingFare"]).optional(),
    paymentCreating: z.boolean().optional(),
    canCreate: z.boolean().optional(),
    canReissue: z.boolean().optional(),
    canSwitchToFull: z.boolean().optional(),
  });

export type CustomerBookingPaymentAction = "reissue" | "switch-to-full";

export const CustomerBookingCreationSchema = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.enum(["created", "reopened", "already_confirmed"]),
    booking: CustomerBookingCreationSummarySchema,
  }),
  z.object({
    outcome: z.enum(["price_changed", "capacity_exceeded"]),
    quote: z.object({
      adultPriceVnd: z.int().nonnegative(),
      childPriceVnd: z.int().nonnegative().optional(),
      infantPriceVnd: z.int().nonnegative().optional(),
      remainingSeats: z.int().nonnegative(),
      totalVnd: z.int().nonnegative().optional(),
    }),
  }),
]);

export type CustomerBookingCreation = z.infer<
  typeof CustomerBookingCreationSchema
>;

export const CustomerDepartureChangeOptionsSchema = z.object({
  items: z.array(
    z.object({
      departureId: z.string().uuid(),
      departureDate: z.iso.date(),
      totalVnd: z.number().int().nonnegative(),
      priceDifferenceVnd: z.number().int(),
    }),
  ),
});

export type CustomerDepartureChangeOption = z.infer<
  typeof CustomerDepartureChangeOptionsSchema
>["items"][number];
