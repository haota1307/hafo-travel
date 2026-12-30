"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bookingsApi } from "./bookings.api";
import type {
  Booking,
  BookingFilters,
  CancelBookingInput,
  WriteBooking,
  BookingPassenger,
  BookingContact,
  BookingCountsInput,
  ChangeBookingDepartureInput,
  ResolveBookingRequestInput,
} from "./bookings.schema";

export type BookingReader = { actorId: string; roleId: string };

const paymentKeys = [
  "booking-balance",
  "payments",
  "payment",
  "payment-activity",
  "payment-bookings",
];

function useRefreshBooking(
  reader: BookingReader,
  locale: string,
  relatedKeys: string[] = [],
) {
  const client = useQueryClient();

  return (booking: Booking) => {
    client.setQueryData(["booking", reader, locale, booking.id], booking);

    return Promise.all(
      [
        "sagas",
        "bookings",
        "booking",
        "booking-history",
        "inquiry-bookings",
        "booking-count-options",
        "booking-change-departure-options",
        "booking-departures",
        "departures",
        "departure-operations",
        "overview",
        ...relatedKeys,
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  };
}

export function useInquiryBookings(
  reader: BookingReader,
  locale: string,
  inquiryId: string,
  page: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["inquiry-bookings", reader, locale, inquiryId, page],
    queryFn: ({ signal }) =>
      bookingsApi.list(locale, page, 10, "", signal, {}, inquiryId),
    enabled,
    refetchInterval: 15000,
  });
}

export function useCheckBookingDuplicates() {
  return useMutation({
    mutationFn: (input: WriteBooking) => bookingsApi.duplicates(input),
    retry: false,
  });
}

export function useBookingHistory(
  reader: BookingReader,
  locale: string,
  id: string,
) {
  return useQuery({
    queryKey: ["booking-history", reader, locale, id],
    queryFn: ({ signal }) => bookingsApi.history(id, locale, signal),
    refetchInterval: 15000,
  });
}

export function useCancelBooking(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale, paymentKeys);

  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...input }: CancelBookingInput & { id: string }) =>
      bookingsApi.cancel(id, locale, input),
    onError: (_error, { id }) =>
      client.invalidateQueries({ queryKey: ["booking", reader, locale, id] }),
    onSuccess: refresh,
  });
}

export function useResolveBookingCustomerRequest(
  reader: BookingReader,
  locale: string,
  id: string,
  requestId: string,
  type: "cancellation" | "departure_change",
) {
  const refresh = useRefreshBooking(reader, locale, paymentKeys);
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: ResolveBookingRequestInput) =>
      bookingsApi.resolveCustomerRequest(id, requestId, type, locale, input),
    onSuccess: refresh,
    onError: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["booking", reader, locale, id] }),
        client.invalidateQueries({ queryKey: ["bookings", reader] }),
      ]),
  });
}

export function useBookings(
  reader: BookingReader,
  locale: string,
  page: number,
  limit: number,
  search: string,
  enabled: boolean,
  filters: BookingFilters = {},
) {
  return useQuery({
    queryKey: ["bookings", reader, locale, page, limit, search, filters],
    queryFn: ({ signal }) =>
      bookingsApi.list(locale, page, limit, search, signal, filters),
    enabled,
    refetchInterval: 15000,
  });
}

export function useBooking(reader: BookingReader, locale: string, id?: string) {
  return useQuery({
    queryKey: ["booking", reader, locale, id],
    queryFn: ({ signal }) => bookingsApi.get(id ?? "", locale, signal),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ||
      query.state.data?.customerRequest?.status === "pending"
        ? 15000
        : false,
  });
}

export function useBookingDepartures(
  reader: BookingReader,
  locale: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["booking-departures", reader, locale],
    queryFn: ({ signal }) => bookingsApi.departures(locale, signal),
    enabled,
  });
}

export function useCreateBooking(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale, ["inquiries"]);
  const mutation = useMutation({
    mutationFn: (input: WriteBooking) =>
      bookingsApi.create(input, locale, reader.actorId),
    retry: false,
    onSuccess: refresh,
  });

  return {
    ...mutation,
    discardKey: () => bookingsApi.reset(locale, reader.actorId),
  };
}

export function useConfirmBooking(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale);

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      bookingsApi.confirm(id, locale, note),
    onSuccess: refresh,
  });
}

export function useExtendBookingHold(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale);

  return useMutation({
    mutationFn: ({
      id,
      holdExpiresAt,
    }: {
      id: string;
      holdExpiresAt: string;
    }) => bookingsApi.extendHold(id, locale, holdExpiresAt),
    onSuccess: refresh,
  });
}

export function useAdjustBookingPrice(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale, paymentKeys);

  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: Pick<
      WriteBooking,
      "discountVnd" | "surchargeVnd" | "discountReason" | "surchargeReason"
    > & { id: string }) => bookingsApi.adjustPrice(id, locale, input),
    onSuccess: refresh,
  });
}

export function useUpdateBookingPassengers(
  reader: BookingReader,
  locale: string,
) {
  const refresh = useRefreshBooking(reader, locale);
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      passengers,
      confirmedPresentPassengerIds,
    }: {
      id: string;
      passengers: BookingPassenger[];
      confirmedPresentPassengerIds?: string[];
    }) =>
      bookingsApi.updatePassengers(
        id,
        locale,
        passengers,
        confirmedPresentPassengerIds,
      ),
    onSuccess: refresh,
    onError: (_error, { id }) =>
      client.invalidateQueries({ queryKey: ["booking", reader, locale, id] }),
  });
}

export function useBookingCustomers(reader: BookingReader, search: string) {
  return useQuery({
    queryKey: ["booking-customers", reader, search],
    queryFn: ({ signal }) => bookingsApi.customers(search, signal),
  });
}

export function useUpdateBookingContact(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale);

  return useMutation({
    mutationFn: ({ id, ...input }: BookingContact & { id: string }) =>
      bookingsApi.updateContact(id, locale, input),
    onSuccess: refresh,
  });
}

export function useBookingCountOptions(
  reader: BookingReader,
  locale: string,
  id: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["booking-count-options", reader, locale, id],
    queryFn: ({ signal }) => bookingsApi.countOptions(id, locale, signal),
    enabled,
  });
}

export function useUpdateBookingCounts(reader: BookingReader, locale: string) {
  const refresh = useRefreshBooking(reader, locale, paymentKeys);

  return useMutation({
    mutationFn: ({ id, ...input }: BookingCountsInput & { id: string }) =>
      bookingsApi.updateCounts(id, locale, input),
    onSuccess: refresh,
  });
}

export function useBookingChangeDepartureOptions(
  reader: BookingReader,
  locale: string,
  id: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["booking-change-departure-options", reader, locale, id],
    queryFn: ({ signal }) =>
      bookingsApi.changeDepartureOptions(id, locale, signal),
    enabled,
  });
}

export function useChangeBookingDeparture(
  reader: BookingReader,
  locale: string,
) {
  const refresh = useRefreshBooking(reader, locale, paymentKeys);

  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: ChangeBookingDepartureInput & { id: string }) =>
      bookingsApi.changeDeparture(id, locale, input),
    onSuccess: refresh,
  });
}
