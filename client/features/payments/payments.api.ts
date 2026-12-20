import { z } from "zod";
import http from "@/lib/http";
import { idempotentPost } from "@/lib/create-idempotency";
import {
  paymentActivitySchema,
  bulkCancellationSchema,
  paymentSchema,
  paymentBookingSchema,
  bookingBalanceSchema,
  createPaymentSchema,
  reissuePaymentSchema,
  paymentReasonSchema,
  bulkCancelInputSchema,
  type ReissuePaymentInput,
  type PaymentReason,
  type BulkCancelInput,
  type CreatePaymentInput,
  transactionSchema,
  reconciliationSchema,
  type ReconciliationInput,
  type SyncRange,
  type PaymentKind,
  type PaymentFilters,
} from "./payments.schema";

const paymentsPage = z.object({
  payments: z.array(paymentSchema),
  total: z.int().nonnegative(),
});

const transactionsPage = z.object({
  transactions: z.array(transactionSchema),
  total: z.int().nonnegative(),
});

function listPath(kind: PaymentKind) {
  return kind === "requests" ? "/payments" : "/payments/transactions";
}

export const paymentsApi = {
  async bookingOptions(search: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/payments/bookings/options?${new URLSearchParams({ search })}`,
      { signal },
    );

    return z.object({ items: z.array(paymentBookingSchema) }).parse(payload)
      .items;
  },

  async bookingBalance(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/payments/bookings/${encodeURIComponent(id)}`,
      { signal },
    );

    return bookingBalanceSchema.parse(payload);
  },

  create(input: CreatePaymentInput, actorId: string) {
    const body = createPaymentSchema.parse(input);

    return idempotentPost(
      "occurredAt" in body ? "/payments/cash" : "/payments",
      body,
      (payload) => paymentSchema.parse(payload),
      { actorId },
    );
  },

  reissue(paymentId: string, input: ReissuePaymentInput, actorId: string) {
    return idempotentPost(
      `/payments/${encodeURIComponent(paymentId)}/reissue`,
      reissuePaymentSchema.parse(input),
      (payload) => paymentSchema.parse(payload),
      { actorId },
    );
  },

  async syncTransactions(range: SyncRange) {
    const { payload } = await http.post("/payments/transactions/sync", range);

    return z.object({ processed: z.int().nonnegative() }).parse(payload);
  },

  async reconcile(transactionId: string, input: ReconciliationInput) {
    const { action, ...body } = reconciliationSchema.parse(input);
    const { payload } = await http.post(
      `/payments/transactions/${encodeURIComponent(transactionId)}/${action}`,
      body,
    );

    return transactionSchema.pick({ transactionId: true }).parse(payload);
  },

  async voidCash(paymentId: string, input: PaymentReason) {
    const { payload } = await http.post(
      `/payments/${encodeURIComponent(paymentId)}/void-cash`,
      paymentReasonSchema.parse(input),
    );

    return paymentSchema.parse(payload);
  },

  async cancel(paymentId: string, input: PaymentReason) {
    const { payload } = await http.post(
      `/payments/${encodeURIComponent(paymentId)}/cancel`,
      paymentReasonSchema.parse(input),
    );

    return paymentSchema.parse(payload);
  },

  async bulkCancel(input: BulkCancelInput) {
    const { payload } = await http.post(
      "/payments/bulk-cancel",
      bulkCancelInputSchema.parse(input),
    );

    return bulkCancellationSchema.parse(payload).results;
  },

  async list(
    kind: PaymentKind,
    page: number,
    limit: number,
    signal: AbortSignal,
    filters: PaymentFilters = {},
  ) {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });

    for (const [key, value] of Object.entries(filters)) {
      if (value) {
        params.set(key, value);
      }
    }

    const { payload } = await http.getAuthenticated(
      `${listPath(kind)}?${params}`,
      { signal },
    );

    if (kind === "transactions") {
      const { transactions, total } = transactionsPage.parse(payload);

      return { items: transactions, total };
    }

    const { payments, total } = paymentsPage.parse(payload);

    return { items: payments, total };
  },

  async bookingPayments(bookingId: string, page: number, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/payments/bookings/${encodeURIComponent(bookingId)}/requests?page=${page}&limit=10`,
      { signal },
    );

    return paymentsPage.parse(payload);
  },

  async activity(paymentId: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/payments/${encodeURIComponent(paymentId)}/activity`,
      { signal },
    );

    return paymentActivitySchema.parse(payload);
  },

  async detail(kind: PaymentKind, id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${listPath(kind)}/${encodeURIComponent(id)}`,
      { signal },
    );

    return kind === "requests"
      ? paymentSchema.parse(payload)
      : transactionSchema.parse(payload);
  },
};
