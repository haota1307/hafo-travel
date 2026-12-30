import { z } from "zod";

const amountSchema = z.int().positive();

export const paymentMethodSchema = z.enum(["transfer", "cash"]);

export const paymentTypeSchema = z.enum(["full", "deposit", "supplement"]);

export const paymentBookingSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
});

export const bookingBalanceSchema = paymentBookingSchema.extend({
  totalVnd: z.int().nonnegative(),
  paidVnd: z.int().nonnegative(),
  pendingVnd: z.int().nonnegative(),
  remainingVnd: z.int().nonnegative(),
  updatingFare: z.boolean().optional(),
  depositPaid: z.boolean(),
  status: z.enum(["pending", "cancelled", "confirmed"]),
  holdExpiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});

export type BookingBalance = z.infer<typeof bookingBalanceSchema>;

const syncTime = z.iso
  .time()
  .transform((time) => (time.length === 5 ? time + ":00" : time));

export const syncFormSchema = z
  .object({
    fromDate: z.iso.date(),
    fromTime: syncTime,
    toDate: z.iso.date(),
    toTime: syncTime,
  })
  .transform(({ fromDate, fromTime, toDate, toTime }) => ({
    from: `${fromDate}T${fromTime}+07:00`,
    to: `${toDate}T${toTime}+07:00`,
  }))
  .refine(({ from, to }) => Date.parse(from) <= Date.parse(to));

export type SyncFormValues = z.input<typeof syncFormSchema>;

export type SyncRange = z.output<typeof syncFormSchema>;

export const bulkCancellationSchema = z.object({
  results: z.array(z.object({ paymentId: z.uuid(), cancelled: z.boolean() })),
});

export const collectionSchema = z.discriminatedUnion("paymentType", [
  z.object({ paymentType: z.literal("full") }),
  z.object({
    paymentType: z.literal("supplement"),
    amount: z.string().optional(),
  }),
  z.object({
    paymentType: z.literal("deposit"),
    percent: z.string().optional(),
    amount: z.string().optional(),
  }),
]);

export type CollectionInput = z.infer<typeof collectionSchema>;

export const reissuePaymentSchema = z.object({
  expiresInMinutes: z.int().positive().max(2147483647),
});

export type ReissuePaymentInput = z.infer<typeof reissuePaymentSchema>;

const paymentAmountSchema = z.strictObject({
  bookingId: z.uuid(),
  paymentType: paymentTypeSchema,
  amount: amountSchema,
});

const cashReceiptSchema = paymentAmountSchema.extend({
  occurredAt: z.iso.datetime({ offset: true }),
  note: z.string().trim().optional(),
  replacePaymentId: z.uuid().optional(),
});

export const createPaymentSchema = z.union([
  paymentAmountSchema.extend(reissuePaymentSchema.shape),
  cashReceiptSchema,
]);

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const paymentFormSchema = reissuePaymentSchema.extend({
  collection: collectionSchema,
  bookingId: paymentAmountSchema.shape.bookingId,
  cashDate: z.iso.date(),
  cashTime: z.iso.time(),
  note: cashReceiptSchema.shape.note,
});

export type PaymentFormValues = z.infer<typeof paymentFormSchema>;

export const paymentSchema = z.object({
  canReissue: z.boolean().optional(),
  bookingCode: z.string().optional(),
  customerName: z.string().optional(),
  paymentType: paymentTypeSchema.optional(),
  method: paymentMethodSchema.optional(),
  paidAt: z.iso.datetime().optional(),
  createdBy: z.string().optional(),
  paymentId: z.uuid(),
  paymentCode: z.string(),
  referenceId: z.string(),
  collectionId: z.string(),
  amount: amountSchema,
  createdAt: z.iso.datetime(),
  expiresAt: z.union([z.iso.datetime(), z.literal("")]),
  description: z.string(),
  status: z.enum(["PENDING", "SUCCEEDED", "EXPIRED", "CANCELLED"]),
  bankTransfer: z
    .object({
      bankCode: z.string(),
      accountNumber: z.string(),
      accountName: z.string(),
      transferContent: z.string(),
      qrCodeUrl: z.string(),
    })
    .optional(),
});

export const paymentFiltersSchema = z.object({
  search: z.string().max(100).optional(),
  method: paymentMethodSchema.optional(),
  paymentType: paymentTypeSchema.optional(),
  status: paymentSchema.shape.status.optional(),
  createdFrom: z.iso.date().optional(),
  createdTo: z.iso.date().optional(),
  expiresFrom: z.iso.date().optional(),
  expiresTo: z.iso.date().optional(),
  sortBy: z
    .enum([
      "paymentCode",
      "customerName",
      "paymentType",
      "method",
      "amount",
      "createdAt",
      "status",
      "expiresAt",
      "paidAt",
      "createdBy",
    ])
    .optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export const transactionSchema = z.object({
  cashVoided: z.boolean().optional(),
  method: paymentMethodSchema.optional(),
  collectedBy: z.string().optional(),
  note: z.string().optional(),
  bookingCode: z.string().optional(),
  customerName: z.string().optional(),
  transactionId: z.uuid(),
  providerTransactionId: z.string(),
  candidatePaymentId: z.uuid().optional(),
  paymentId: z.uuid().optional(),
  paymentCode: z.string().optional(),
  referenceId: z.string().optional(),
  amount: amountSchema,
  occurredAt: z.iso.datetime(),
  status: z.enum(["MATCHED", "RECONCILIATION_REQUIRED", "RECONCILED"]),
  bankCode: z.string(),
  accountNumber: z.string(),
  referenceCode: z.string().optional(),
  content: z.string(),
  reason: z.string().optional(),
  reconciliation: z
    .object({
      actorUserId: z.string(),
      performedAt: z.iso.datetime(),
      reason: z.string(),
      action: z.string(),
    })
    .optional(),
});

export const transactionFiltersSchema = paymentFiltersSchema
  .pick({
    search: true,
    method: true,
    sortOrder: true,
  })
  .extend({
    status: transactionSchema.shape.status.optional(),
    occurredFrom: z.iso.date().optional(),
    occurredTo: z.iso.date().optional(),
    sortBy: z
      .enum([
        "transactionId",
        "paymentCode",
        "customerName",
        "method",
        "amount",
        "occurredAt",
        "status",
        "bankCode",
        "referenceCode",
        "collectedBy",
      ])
      .optional(),
  });

export type PaymentFilters =
  | z.infer<typeof paymentFiltersSchema>
  | z.infer<typeof transactionFiltersSchema>;

export const paymentActivitySchema = z.object({
  transactions: z.array(transactionSchema),
  history: z.array(
    z.object({
      paymentCode: z.string(),
      action: z.enum([
        "CREATED",
        "REISSUED",
        "EXPIRED",
        "SUCCEEDED",
        "CANCELLED",
      ]),
      performedAt: z.iso.datetime(),
      actorUserId: z.string().optional(),
      reason: z.string().optional(),
    }),
  ),
});

export type Payment = z.infer<typeof paymentSchema>;

export type PaymentTransaction = z.infer<typeof transactionSchema>;

export const paymentReasonSchema = z.object({
  reason: z.string().trim().min(1),
});

export type PaymentReason = z.infer<typeof paymentReasonSchema>;

export const bulkCancelInputSchema = paymentReasonSchema.extend({
  paymentIds: z
    .array(z.uuid())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length),
});

export type BulkCancelInput = z.infer<typeof bulkCancelInputSchema>;

export const reconciliationSchema = z.discriminatedUnion("action", [
  paymentReasonSchema.extend({
    action: z.literal("confirm"),
    paymentId: z.uuid(),
  }),
  paymentReasonSchema.extend({ action: z.literal("resolve") }),
]);

export type ReconciliationInput = z.infer<typeof reconciliationSchema>;

export type PaymentRecord = Payment | PaymentTransaction;

export type PaymentKind = "requests" | "transactions";
