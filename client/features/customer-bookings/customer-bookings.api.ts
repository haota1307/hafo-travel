import { idempotentPost } from "@/lib/create-idempotency";
import http from "@/lib/http";
import {
  CustomerBookingCreationSchema,
  CustomerDepartureChangeOptionsSchema,
  type CustomerDepartureChangeOption,
  CustomerBookingDetailSchema,
  CustomerBookingPaymentSchema,
  CustomerBookingsSchema,
  CustomerTourReviewSchema,
  type TourReviewInput,
  CurrentCustomerBookingPaymentSchema,
  type CreateCustomerBooking,
  type CustomerBookingCancellationReason,
  type CustomerBookingEdit,
  type CustomerBookingPaymentAction,
  type CustomerBookingPaymentChoice,
} from "./customer-bookings.schema";

const bookingsPath = "/account/bookings";

function reviewPath(id: string, locale: string) {
  return `${bookingsPath}/${encodeURIComponent(id)}/review?${new URLSearchParams({ locale })}`;
}

function paymentsPath(bookingId: string) {
  return `${bookingsPath}/${encodeURIComponent(bookingId)}/payments`;
}

function paymentPath(bookingId: string, paymentId: string) {
  return `${paymentsPath(bookingId)}/${encodeURIComponent(paymentId)}`;
}

export const customerBookingsApi = {
  async list(locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${bookingsPath}?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return CustomerBookingsSchema.parse(payload);
  },

  async detail(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${bookingsPath}/${encodeURIComponent(id)}?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return CustomerBookingDetailSchema.parse(payload);
  },

  async saveReview(
    id: string,
    locale: string,
    input: TourReviewInput & { mediaIds: string[] },
    mode: "create" | "edit",
  ) {
    const save = mode === "edit" ? http.patch : http.post;
    const { payload } = await save(reviewPath(id, locale), input);

    return CustomerTourReviewSchema.parse(payload);
  },

  async deleteReview(id: string, locale: string) {
    await http.delete(reviewPath(id, locale));
  },

  async cancel(
    id: string,
    reason: CustomerBookingCancellationReason,
    locale: string,
  ) {
    await http.post(
      `${bookingsPath}/${encodeURIComponent(id)}/cancel?${new URLSearchParams({ locale })}`,
      { reason },
    );
  },

  async update(
    id: string,
    locale: string,
    { section, input }: CustomerBookingEdit,
  ) {
    const { payload } = await http.patch(
      `${bookingsPath}/${encodeURIComponent(id)}/${section}?${new URLSearchParams({ locale })}`,
      input,
    );

    return CustomerBookingDetailSchema.parse(payload);
  },

  async requestCancellation(
    id: string,
    reason: CustomerBookingCancellationReason,
    locale: string,
  ) {
    const { payload } = await http.post(
      `${bookingsPath}/${encodeURIComponent(id)}/cancellation-request?${new URLSearchParams({ locale })}`,
      { reason },
    );

    return CustomerBookingDetailSchema.parse(payload);
  },

  async departureChangeOptions(
    id: string,
    locale: string,
    signal: AbortSignal,
  ) {
    const { payload } = await http.getAuthenticated(
      `${bookingsPath}/${encodeURIComponent(id)}/departure-change-options?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return CustomerDepartureChangeOptionsSchema.parse(payload);
  },

  async requestDepartureChange(
    id: string,
    {
      departureId,
      departureDate,
      totalVnd,
      priceDifferenceVnd,
    }: CustomerDepartureChangeOption,
    locale: string,
  ) {
    const { payload } = await http.post(
      `${bookingsPath}/${encodeURIComponent(id)}/departure-change-request?${new URLSearchParams({ locale })}`,
      {
        departureId,
        expectedDepartureDate: departureDate,
        expectedTotalVnd: totalVnd,
        expectedPriceDifferenceVnd: priceDifferenceVnd,
      },
    );

    return CustomerBookingDetailSchema.parse(payload);
  },

  async withdrawRequest(id: string, requestId: string, locale: string) {
    const { payload } = await http.post(
      `${bookingsPath}/${encodeURIComponent(id)}/requests/${encodeURIComponent(requestId)}/withdraw?${new URLSearchParams({ locale })}`,
      {},
    );

    return CustomerBookingDetailSchema.parse(payload);
  },

  create(input: CreateCustomerBooking, locale: string, actorId: string) {
    return idempotentPost(
      `${bookingsPath}?${new URLSearchParams({ locale })}`,
      input,
      CustomerBookingCreationSchema.parse,
      { actorId },
    );
  },

  createPayment(
    bookingId: string,
    choice: CustomerBookingPaymentChoice,
    locale: string,
    actorId: string,
  ) {
    return idempotentPost(
      `${paymentsPath(bookingId)}?${new URLSearchParams({ locale })}`,
      { choice },
      CustomerBookingPaymentSchema.parse,
      { actorId },
    );
  },

  retryCheckout(bookingId: string, locale: string, actorId: string) {
    return idempotentPost(
      `${paymentsPath(bookingId)}?${new URLSearchParams({ locale })}`,
      { choice: "retry" },
      CurrentCustomerBookingPaymentSchema.parse,
      { actorId },
    );
  },

  async payment(
    bookingId: string,
    paymentId: string,
    locale: string,
    signal: AbortSignal,
  ) {
    const { payload } = await http.getAuthenticated(
      `${paymentPath(bookingId, paymentId)}?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return CustomerBookingPaymentSchema.parse(payload);
  },

  paymentEventsUrl(bookingId: string, paymentId: string, locale: string) {
    return `/api/backend${paymentPath(bookingId, paymentId)}/events?${new URLSearchParams({ locale })}`;
  },

  async currentPayment(bookingId: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${paymentsPath(bookingId)}/current?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return CurrentCustomerBookingPaymentSchema.parse(payload);
  },

  updatePayment(
    bookingId: string,
    paymentId: string,
    action: CustomerBookingPaymentAction,
    locale: string,
    actorId: string,
  ) {
    return idempotentPost(
      `${paymentPath(bookingId, paymentId)}/${action}?${new URLSearchParams({ locale })}`,
      action === "switch-to-full" ? { confirmed: true } : {},
      CustomerBookingPaymentSchema.parse,
      { actorId },
    );
  },

  paymentQrUrl(bookingId: string, paymentId: string, locale: string) {
    return `/api/backend${paymentPath(bookingId, paymentId)}/qr?${new URLSearchParams({ locale })}`;
  },
};
