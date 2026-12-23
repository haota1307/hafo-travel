import { z } from "zod";

export const refundMethods = ["cash", "transfer"] as const;

export const refundStatuses = ["active", "voided"] as const;

export const refundBankReferenceMaxLength = 255;

export const refundReasons = [
  "booking_cancelled",
  "departure_changed",
  "booking_adjusted",
  "overpayment",
  "other",
] as const;

export const refundAttachmentLimit = 5;
export const refundAttachmentMaxBytes = 10 * 1024 * 1024;

export const refundAttachmentTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const refundAttachmentSchema = z.object({
  mediaId: z.uuid(),
  name: z.string(),
  mimeType: z.enum(refundAttachmentTypes),
  bytes: z.int().positive().max(refundAttachmentMaxBytes),
  uploadedBy: z.string(),
  uploadedAt: z.iso.datetime(),
});

export type RefundAttachment = z.infer<typeof refundAttachmentSchema>;

export const refundSchema = z.object({
  refundId: z.uuid(),
  bookingId: z.uuid(),
  bookingCode: z.string(),
  customerName: z.string().optional(),
  tourTitle: z.string().optional(),
  code: z.string(),
  amount: z.int().positive(),
  method: z.enum(refundMethods),
  bankReference: z.string().nullish(),
  occurredAt: z.iso.datetime(),
  reason: z.enum(refundReasons),
  reasonDetail: z.string().nullish(),
  note: z.string().nullish(),
  createdBy: z.string(),
  createdAt: z.iso.datetime(),
  voidedAt: z.iso.datetime().nullish(),
  voidedBy: z.string().nullish(),
  voidReason: z.string().nullish(),
  attachments: z.array(refundAttachmentSchema).default([]),
});

export const refundListSchema = z.object({
  items: z.array(refundSchema),
  total: z.int().nonnegative(),
  createdByOptions: z.array(z.string()).default([]),
});

export const refundFiltersSchema = z.object({
  search: z.string().max(refundBankReferenceMaxLength).optional(),
  occurredFrom: z.iso.date().optional(),
  occurredTo: z.iso.date().optional(),
  method: z.enum(refundMethods).optional(),
  reason: z.enum(refundReasons).optional(),
  status: z.enum(refundStatuses).optional(),
  createdBy: z.string().optional(),
  sortBy: z
    .enum([
      "code",
      "bookingCode",
      "amount",
      "method",
      "reason",
      "status",
      "occurredAt",
      "createdBy",
      "bankReference",
      "createdAt",
    ])
    .optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export const refundFormSchema = z
  .object({
    amount: z.int().positive(),
    method: z.enum(refundMethods),
    bankReference: z
      .string()
      .trim()
      .max(refundBankReferenceMaxLength)
      .optional(),
    date: z.iso.date(),
    time: z.iso.time(),
    reason: z.enum(refundReasons),
    reasonDetail: z.string().trim().max(1000),
    note: z.string().trim().max(2000),
  })
  .refine(
    ({ reason, reasonDetail }) => reason !== "other" || reasonDetail.length > 0,
    { path: ["reasonDetail"] },
  );

export type Refund = z.infer<typeof refundSchema>;

export type RefundFilters = z.infer<typeof refundFiltersSchema>;

export type RefundFormValues = z.infer<typeof refundFormSchema>;

export type CreateRefundInput = Omit<RefundFormValues, "date" | "time"> & {
  bookingId: string;
  occurredAt: string;
  attachmentIds?: string[];
};
