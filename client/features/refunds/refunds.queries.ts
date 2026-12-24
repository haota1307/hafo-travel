"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import type { PaymentReason } from "@/features/payments/payments.schema";
import { HttpError } from "@/lib/http";
import { refundsApi } from "./refunds.api";
import type {
  CreateRefundInput,
  Refund,
  RefundFilters,
} from "./refunds.schema";

export function useRefunds(
  reader: BookingReader,
  page: number,
  limit: number,
  locale: string,
  filters: RefundFilters,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["refunds", reader, locale, page, limit, filters],
    queryFn: ({ signal }) =>
      refundsApi.list(page, limit, locale, filters, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useRefundDetail(
  reader: BookingReader,
  refundId: string,
  locale: string,
) {
  return useQuery({
    queryKey: ["refund", reader, refundId, locale],
    queryFn: ({ signal }) => refundsApi.detail(refundId, locale, signal),
  });
}

export function useBookingRefunds(reader: BookingReader, bookingId: string) {
  return useQuery({
    queryKey: ["booking-refunds", reader, bookingId],
    queryFn: ({ signal }) => refundsApi.bookingHistory(bookingId, signal),
    refetchInterval: 15000,
  });
}

function useRefreshRefunds(reader: BookingReader, bookingId: string) {
  const client = useQueryClient();

  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["departure-operations"] }),
      client.invalidateQueries({ queryKey: ["booking", reader] }),
      client.invalidateQueries({ queryKey: ["bookings", reader] }),
      client.invalidateQueries({
        queryKey: ["booking-balance", reader, bookingId],
      }),
      client.invalidateQueries({
        queryKey: ["booking-refunds", reader, bookingId],
      }),
      client.invalidateQueries({ queryKey: ["refunds", reader] }),
      client.invalidateQueries({ queryKey: ["overview", "payments"] }),
      client.invalidateQueries({ queryKey: ["overview", "tour-revenue"] }),
    ]);
}

export function isRefundOutcomeUnconfirmed(error: unknown) {
  return (
    !(error instanceof HttpError) || error.status === 408 || error.status >= 500
  );
}

export function useCreateRefund(reader: BookingReader, bookingId: string) {
  const refreshBooking = useRefreshRefunds(reader, bookingId);

  return useMutation({
    mutationFn: (input: CreateRefundInput) =>
      refundsApi.create(input, reader.actorId),
    onSuccess: refreshBooking,
    onError: (error) => {
      if (
        isRefundOutcomeUnconfirmed(error) ||
        (error instanceof HttpError && error.status === 409)
      ) {
        return refreshBooking();
      }
    },
  });
}

function useRefreshAttachments(reader: BookingReader, refund: Refund) {
  const client = useQueryClient();

  return function refreshDetails() {
    return Promise.all([
      client.invalidateQueries({
        queryKey: ["refund", reader, refund.refundId],
      }),
      client.invalidateQueries({
        queryKey: ["booking-refunds", reader, refund.bookingId],
      }),
      client.invalidateQueries({ queryKey: ["refunds", reader] }),
    ]);
  };
}

export function useRemoveRefundAttachment(
  reader: BookingReader,
  refund: Refund,
) {
  const refreshDetails = useRefreshAttachments(reader, refund);

  return useMutation({
    mutationFn: (mediaId: string) =>
      refundsApi.removeAttachment(refund.refundId, mediaId),
    onSettled: refreshDetails,
  });
}

export function useAppendRefundAttachments(
  reader: BookingReader,
  refund: Refund,
) {
  const refreshDetails = useRefreshAttachments(reader, refund);

  return useMutation({
    mutationFn: (attachmentIds: string[]) =>
      refundsApi.appendAttachments(refund.refundId, attachmentIds),
    onSuccess: refreshDetails,
    onError: (error) => {
      if (error instanceof HttpError && error.status === 409) {
        return refreshDetails();
      }
    },
  });
}

export function useVoidRefund(reader: BookingReader, refund: Refund) {
  const client = useQueryClient();
  const refreshBooking = useRefreshRefunds(reader, refund.bookingId);

  return useMutation({
    mutationFn: (input: PaymentReason) =>
      refundsApi.voidRefund(refund.refundId, input),
    onSuccess: (updated) => {
      client.setQueryData<Refund[]>(
        ["booking-refunds", reader, refund.bookingId],
        (items) =>
          items?.map((item) =>
            item.refundId === updated.refundId ? updated : item,
          ),
      );

      return Promise.all([
        refreshBooking(),
        client.invalidateQueries({
          queryKey: ["refund", reader, refund.refundId],
        }),
      ]);
    },
    onError: (error) => {
      if (error instanceof HttpError && error.status === 409) {
        return refreshBooking();
      }
    },
  });
}
