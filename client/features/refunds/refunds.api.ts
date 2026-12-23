import { z } from "zod";
import type { PaymentReason } from "@/features/payments/payments.schema";
import { idempotentPost } from "@/lib/create-idempotency";
import http from "@/lib/http";
import {
  refundAttachmentSchema,
  refundListSchema,
  refundSchema,
  type CreateRefundInput,
  type RefundFilters,
} from "./refunds.schema";

export const refundsApi = {
  async list(
    page: number,
    limit: number,
    locale: string,
    filters: RefundFilters,
    signal: AbortSignal,
  ) {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      locale,
    });

    for (const [key, value] of Object.entries(filters)) {
      if (value) {
        params.set(key, value);
      }
    }

    const { payload } = await http.getAuthenticated(
      `/payments/refunds/list?${params}`,
      { signal },
    );

    return refundListSchema.parse(payload);
  },

  async detail(refundId: string, locale: string, signal: AbortSignal) {
    const params = new URLSearchParams({ locale });
    const { payload } = await http.getAuthenticated(
      `/payments/refunds/${refundId}?${params}`,
      { signal },
    );

    return refundSchema.parse(payload);
  },

  async bookingHistory(bookingId: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `/payments/refunds?${new URLSearchParams({ bookingId })}`,
      { signal },
    );

    return z.object({ refunds: z.array(refundSchema) }).parse(payload).refunds;
  },

  create(input: CreateRefundInput, actorId: string) {
    return idempotentPost(
      "/payments/refunds",
      input,
      (payload) => refundSchema.parse(payload),
      { actorId },
    );
  },

  async uploadAttachment(
    bookingId: string,
    uploadId: string,
    file: File,
    mimeType: string,
    refundId?: string,
  ) {
    const query = new URLSearchParams({ uploadId });
    const path = refundId
      ? `/payments/refunds/${encodeURIComponent(refundId)}/attachments/upload`
      : "/payments/refunds/attachments";

    if (!refundId) {
      query.set("bookingId", bookingId);
    }

    const { payload } = await http.post(`${path}?${query}`, file, {
      headers: {
        "Content-Type": mimeType,
        "X-Filename": encodeURIComponent(file.name),
      },
      signal: AbortSignal.timeout(30_000),
    });

    return refundAttachmentSchema.parse(payload);
  },

  async appendAttachments(refundId: string, attachmentIds: string[]) {
    const { payload } = await http.post(
      `/payments/refunds/${encodeURIComponent(refundId)}/attachments`,
      { attachmentIds },
    );

    return refundSchema.parse(payload);
  },

  async removeAttachment(refundId: string, mediaId: string) {
    const { payload } = await http.delete(
      `/payments/refunds/${encodeURIComponent(refundId)}/attachments/${encodeURIComponent(mediaId)}`,
    );

    return refundSchema.parse(payload);
  },

  attachmentUrl(refundId: string, mediaId: string, bookingId?: string) {
    const source = bookingId ? `/booking/${encodeURIComponent(bookingId)}` : "";

    return `/api/backend/payments/refunds${source}/${encodeURIComponent(refundId)}/attachments/${encodeURIComponent(mediaId)}`;
  },

  async voidRefund(refundId: string, input: PaymentReason) {
    const { payload } = await http.post(
      `/payments/refunds/${encodeURIComponent(refundId)}/void`,
      input,
    );

    return refundSchema.parse(payload);
  },
};
