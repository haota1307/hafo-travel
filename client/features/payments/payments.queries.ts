"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { HttpError } from "@/lib/http";
import { paymentsApi } from "./payments.api";
import type {
  BulkCancelInput,
  CreatePaymentInput,
  ReissuePaymentInput,
  PaymentReason,
  Payment,
  PaymentKind,
  PaymentFilters,
  ReconciliationInput,
  SyncRange,
} from "./payments.schema";

export type PaymentReader = { actorId: string; roleId: string };

function refreshPaymentData(
  client: QueryClient,
  reader: PaymentReader,
  {
    bookingId,
    receiptsChanged = false,
    detailCurrent = false,
    balanceCurrent = false,
  }: {
    bookingId?: string;
    receiptsChanged?: boolean;
    detailCurrent?: boolean;
    balanceCurrent?: boolean;
  } = {},
) {
  const keys: QueryKey[] = [
    ["payments", reader],
    ["payment-activity", reader],
  ];

  if (!detailCurrent) {
    keys.push(["payment", reader]);
  }
  if (!balanceCurrent) {
    keys.push(
      bookingId
        ? ["booking-balance", reader, bookingId]
        : ["booking-balance", reader],
    );
  }
  if (receiptsChanged) {
    keys.push(
      ["booking", reader],
      ["bookings", reader],
      ["inquiry-bookings", reader],
      ["booking-history", reader],
      ["booking-departures", reader],
      ["departures"],
      ["overview"],
    );
  }

  return Promise.all(
    keys.map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}

export function usePaymentBookings(
  reader: PaymentReader,
  search: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["payment-bookings", reader, search],
    queryFn: ({ signal }) => paymentsApi.bookingOptions(search, signal),
    enabled,
  });
}

export function useBookingBalance(reader: PaymentReader, bookingId: string) {
  return useQuery({
    queryKey: ["booking-balance", reader, bookingId],
    queryFn: ({ signal }) => paymentsApi.bookingBalance(bookingId, signal),
    refetchInterval: ({ state }) => (state.data?.updatingFare ? 3000 : false),
    enabled: Boolean(bookingId),
  });
}

export function useCreatePayment(reader: PaymentReader) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePaymentInput) =>
      paymentsApi.create(input, reader.actorId),
    onSuccess: (payment) => {
      client.setQueryData(
        ["payment", reader, "requests", payment.paymentId],
        payment,
      );
    },
    onSettled: (_data, error, input) => {
      const cash = "occurredAt" in input;

      if (
        error &&
        cash &&
        !input.replacePaymentId &&
        !(error instanceof HttpError && error.status === 409)
      ) {
        return;
      }

      void refreshPaymentData(client, reader, {
        bookingId: input.bookingId,
        receiptsChanged: cash,
      });
    },
  });
}

export function useReissuePayment(reader: PaymentReader, payment: Payment) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: ReissuePaymentInput) =>
      paymentsApi.reissue(payment.paymentId, input, reader.actorId),
    onSuccess: (created) => {
      client.setQueryData(
        ["payment", reader, "requests", created.paymentId],
        created,
      );
    },
    onSettled: () => {
      void refreshPaymentData(client, reader, {
        bookingId: payment.referenceId,
      });
    },
  });
}

export function useSyncTransactions(reader: PaymentReader) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (range: SyncRange) => paymentsApi.syncTransactions(range),
    onSettled: () => {
      void refreshPaymentData(client, reader, { receiptsChanged: true });
    },
  });
}

export function useReconcileTransaction(
  reader: PaymentReader,
  transactionId: string,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: ReconciliationInput) =>
      paymentsApi.reconcile(transactionId, input),
    onSettled: () => {
      void refreshPaymentData(client, reader, { receiptsChanged: true });
    },
  });
}

export function useVoidCash(reader: PaymentReader, paymentId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (input: PaymentReason) => {
      const payment = await paymentsApi.voidCash(paymentId, input);
      const bookingId = payment.referenceId;
      const queryKey = ["booking-balance", reader, bookingId];

      await client.cancelQueries({ queryKey });
      const balance = await client
        .fetchQuery({
          queryKey,
          queryFn: ({ signal }) =>
            paymentsApi.bookingBalance(bookingId, signal),
          staleTime: 0,
        })
        .catch(() => null);

      return balance;
    },
    onSettled: (balance) => {
      void refreshPaymentData(client, reader, {
        receiptsChanged: true,
        balanceCurrent: Boolean(balance),
      });
    },
  });
}

export function useCancelPayment(reader: PaymentReader, payment: Payment) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: PaymentReason) =>
      paymentsApi.cancel(payment.paymentId, input),
    onSettled: () =>
      refreshPaymentData(client, reader, { bookingId: payment.referenceId }),
  });
}

export function useBulkCancelPayments(reader: PaymentReader) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (input: BulkCancelInput) => paymentsApi.bulkCancel(input),
    onSettled: () => {
      void refreshPaymentData(client, reader);
    },
  });
}

export function usePayments(
  reader: PaymentReader,
  kind: PaymentKind,
  page: number,
  limit: number,
  filters: PaymentFilters = {},
  enabled = true,
  autoRefresh = false,
) {
  return useQuery({
    queryKey: ["payments", reader, kind, page, limit, filters],
    queryFn: ({ signal }) =>
      paymentsApi.list(kind, page, limit, signal, filters),
    enabled,
    refetchInterval: autoRefresh ? 30_000 : false,
  });
}

export function useBookingPayments(
  reader: PaymentReader,
  bookingId: string,
  page: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["payments", reader, "booking", bookingId, page],
    queryFn: ({ signal }) =>
      paymentsApi.bookingPayments(bookingId, page, signal),
    enabled,
  });
}

export function usePaymentActivity(reader: PaymentReader, paymentId: string) {
  return useQuery({
    queryKey: ["payment-activity", reader, paymentId],
    queryFn: ({ signal }) => paymentsApi.activity(paymentId, signal),
  });
}

export function usePaymentDetail(
  reader: PaymentReader,
  kind: PaymentKind,
  id: string,
  onPaid: (code: string) => void,
) {
  const client = useQueryClient();
  const pendingId = useRef<string | undefined>(undefined);
  const detail = useQuery({
    queryKey: ["payment", reader, kind, id],
    queryFn: ({ signal }) => paymentsApi.detail(kind, id, signal),
    staleTime: 0,
    refetchInterval: ({ state: { data } }) => {
      if (data?.status !== "PENDING" || data.method === "cash") {
        return false;
      }

      const remaining = Date.parse(data.expiresAt) - Date.now();

      return remaining > 0 ? Math.min(5000, remaining) : false;
    },
  });

  useEffect(() => {
    const payment = detail.data;
    const previous = pendingId.current;
    pendingId.current =
      payment?.status === "PENDING" ? payment.paymentId : undefined;

    if (
      !payment ||
      "transactionId" in payment ||
      payment.paymentId !== previous ||
      payment.status === "PENDING"
    ) {
      return;
    }

    void refreshPaymentData(client, reader, {
      bookingId: payment.referenceId,
      receiptsChanged: payment.status === "SUCCEEDED",
      detailCurrent: true,
    });

    if (payment.status === "SUCCEEDED") {
      onPaid(payment.paymentCode);
    }
  }, [client, detail.data, onPaid, reader]);

  return detail;
}
