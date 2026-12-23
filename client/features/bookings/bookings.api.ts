import { z } from "zod";
import http from "@/lib/http";
import { idempotentPost, resetCreateKey } from "@/lib/create-idempotency";
import {
  bookingSchema,
  cancelBookingSchema,
  type CancelBookingInput,
  bookingHistorySchema,
  customerSchema,
  type BookingContact,
  departureSchema,
  type WriteBooking,
  type BookingFilters,
  type BookingPassenger,
  type BookingCountsInput,
  type ChangeBookingDepartureInput,
  resolveBookingRequestSchema,
  type ResolveBookingRequestInput,
} from "./bookings.schema";

export const bookingsApi = {
  async history(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/bookings/${encodeURIComponent(id)}/history?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return z.object({ items: z.array(bookingHistorySchema) }).parse(payload)
      .items;
  },

  async changeDepartureOptions(
    id: string,
    locale: string,
    signal: AbortSignal,
  ) {
    const { payload } = await http.getAuthenticated(
      `/bookings/${encodeURIComponent(id)}/change-departure-options?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return z.object({ items: z.array(departureSchema) }).parse(payload).items;
  },

  async changeDeparture(
    id: string,
    locale: string,
    input: ChangeBookingDepartureInput,
  ) {
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/change-departure?${new URLSearchParams({ locale })}`,
      input,
    );

    return bookingSchema.parse(payload);
  },

  async countOptions(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/bookings/${encodeURIComponent(id)}/count-options?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return departureSchema.parse(payload);
  },

  async updateCounts(id: string, locale: string, input: BookingCountsInput) {
    const { payload } = await http.patch(
      `/bookings/${encodeURIComponent(id)}/counts?${new URLSearchParams({ locale })}`,
      input,
    );

    return bookingSchema.parse(payload);
  },

  async cancel(id: string, locale: string, input: CancelBookingInput) {
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/cancel?${new URLSearchParams({ locale })}`,
      cancelBookingSchema.parse(input),
    );

    return bookingSchema.parse(payload);
  },

  async resolveCustomerRequest(
    id: string,
    requestId: string,
    type: "cancellation" | "departure_change",
    locale: string,
    input: ResolveBookingRequestInput,
  ) {
    const path =
      type === "cancellation"
        ? "cancellation-requests"
        : "departure-change-requests";
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/${path}/${encodeURIComponent(requestId)}/resolve?${new URLSearchParams({ locale })}`,
      resolveBookingRequestSchema.parse(input),
    );

    return bookingSchema.parse(payload);
  },

  async updatePassengers(
    id: string,
    locale: string,
    passengers: BookingPassenger[],
    confirmedPresentPassengerIds?: string[],
  ) {
    const { payload } = await http.patch(
      `/bookings/${encodeURIComponent(id)}/passengers?${new URLSearchParams({ locale })}`,
      {
        passengers: passengerPayload(passengers),
        confirmedPresentPassengerIds,
      },
    );

    return bookingSchema.parse(payload);
  },

  async list(
    locale: string,
    page: number,
    limit: number,
    search: string,
    signal: AbortSignal,
    filters: BookingFilters = {},
    inquiryId?: string,
  ) {
    const query = new URLSearchParams({
      locale,
      page: String(page),
      limit: String(limit),
      search,
    });

    for (const [key, value] of Object.entries(filters)) {
      if (value) {
        query.set(key, value);
      }
    }

    if (inquiryId) {
      query.set("inquiryId", inquiryId);
    }

    const { payload } = await http.getAuthenticated(`/bookings?${query}`, {
      signal,
    });

    return z
      .object({
        items: z.array(bookingSchema),
        total: z.number(),
        pendingCustomerRequestCount: z.number().optional(),
        filterDepartures: z
          .array(
            departureSchema.pick({
              id: true,
              code: true,
              tourId: true,
              tourTitle: true,
            }),
          )
          .default([]),
      })
      .parse(payload);
  },

  async customers(search: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/bookings/customers?${new URLSearchParams({ search, limit: "20" })}`,
      { signal },
    );

    return z.object({ items: z.array(customerSchema) }).parse(payload).items;
  },

  async duplicates(input: WriteBooking) {
    const query = new URLSearchParams({ departureId: input.departureId });

    if (input.email) {
      query.set("email", input.email);
    }
    if (input.phoneNumber) {
      query.set("phoneNumber", input.phoneNumber);
    }

    const { payload } = await http.getAuthenticated(
      `/bookings/duplicates?${query}`,
    );

    return z
      .object({
        items: z.array(z.object({ id: z.string(), code: z.string() })),
      })
      .parse(payload).items;
  },

  async updateContact(id: string, locale: string, input: BookingContact) {
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/contact?${new URLSearchParams({ locale })}`,
      {
        ...input,
        email: input.email || undefined,
        phoneNumber: input.phoneNumber || undefined,
      },
    );

    return bookingSchema.parse(payload);
  },

  async get(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/bookings/${encodeURIComponent(id)}?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return bookingSchema.parse(payload);
  },

  async departures(locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/bookings/departures?${new URLSearchParams({ locale })}`,
      { signal },
    );

    return z.object({ items: z.array(departureSchema) }).parse(payload).items;
  },

  async adjustPrice(
    id: string,
    locale: string,
    input: Pick<
      WriteBooking,
      "discountVnd" | "surchargeVnd" | "discountReason" | "surchargeReason"
    >,
  ) {
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/adjust-price?${new URLSearchParams({ locale })}`,
      input,
    );

    return bookingSchema.parse(payload);
  },

  async confirm(id: string, locale: string, note: string) {
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/confirm?${new URLSearchParams({ locale })}`,
      { note },
    );

    return bookingSchema.parse(payload);
  },

  async extendHold(id: string, locale: string, holdExpiresAt: string) {
    const { payload } = await http.post(
      `/bookings/${encodeURIComponent(id)}/extend-hold?${new URLSearchParams({ locale })}`,
      { holdExpiresAt },
    );

    return bookingSchema.parse(payload);
  },

  async create(input: WriteBooking, locale: string, actorId: string) {
    return idempotentPost(
      `/bookings?${new URLSearchParams({ locale })}`,
      {
        ...input,
        passengers: passengerPayload(input.passengers ?? []),
        email: input.email || undefined,
        phoneNumber: input.phoneNumber || undefined,
        holdExpiresAt: input.holdExpiresAt || undefined,
        note: input.note || undefined,
      },
      bookingSchema.parse,
      { actorId },
    );
  },

  reset(locale: string, actorId: string) {
    resetCreateKey(`/bookings?${new URLSearchParams({ locale })}`, actorId);
  },
};

function passengerPayload(passengers: BookingPassenger[]) {
  return passengers.map(
    ({ id, name, ageGroup, dateOfBirth, gender, phoneNumber, note }) => ({
      id,
      name,
      ageGroup,
      dateOfBirth: dateOfBirth || undefined,
      gender: gender || "other",
      phoneNumber: phoneNumber || undefined,
      note: note || undefined,
    }),
  );
}
