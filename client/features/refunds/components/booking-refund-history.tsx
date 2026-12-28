"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
} from "@/features/dashboard/components/dashboard-sheet";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { PageError } from "@/components/shared/page-error";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import { useBookingRefunds } from "../refunds.queries";
import { RefundActions } from "./refund-actions";
import { RefundDetails, RefundStatusBadge } from "./refund-details";

export function BookingRefundHistory({
  actorName,
  reader,
  bookingId,
  permissions,
}: {
  actorName?: string;
  reader: BookingReader;
  bookingId: string;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.refund");
  const format = useFormatter();
  const [refundId, setRefundId] = useState<string>();
  const history = useBookingRefunds(reader, bookingId);
  const refund = history.data?.find((item) => item.refundId === refundId);

  return (
    <section className="grid gap-3 border-t pt-4">
      <h3 className="font-semibold">{t("history")}</h3>
      {history.isPending && <p role="status">{t("loading")}</p>}
      {history.isError && (
        <PageError
          status={
            history.error instanceof HttpError
              ? history.error.status
              : undefined
          }
          onRetry={() => history.refetch()}
          retrying={history.isFetching}
        />
      )}
      {history.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      )}
      {history.data?.map((item) => (
        <div
          key={item.refundId}
          className="flex items-center gap-2 rounded-lg border pe-2"
        >
          <button
            type="button"
            className="group grid min-w-0 flex-1 gap-1 rounded-lg p-3 text-start text-sm hover:bg-muted"
            onClick={() => setRefundId(item.refundId)}
          >
            <span className="flex flex-wrap justify-between gap-2 font-medium">
              <span className="group-hover:text-table-action group-focus-visible:text-table-action">
                {item.code}
              </span>
              <span>{format.number(item.amount, vndFormatOptions)}</span>
            </span>
            <span className="flex flex-wrap justify-between gap-2 text-muted-foreground">
              <span>{formatDateTime(item.occurredAt)}</span>
              <span>{t(item.voidedAt ? "voided" : item.method)}</span>
            </span>
          </button>
          <RefundActions
            actorName={actorName}
            bookingContext={bookingId}
            refund={item}
            reader={reader}
            permissions={permissions}
            onView={() => setRefundId(item.refundId)}
          />
        </div>
      ))}
      {refund && (
        <DashboardSheet onClose={() => setRefundId(undefined)}>
          <DashboardSheetHeader
            title={refund.code}
            description={t("title")}
            badge={<RefundStatusBadge refund={refund} />}
          />
          <DashboardSheetBody>
            <RefundDetails
              actorName={actorName}
              refund={refund}
              reader={reader}
              permissions={permissions}
              bookingContext={bookingId}
            />
          </DashboardSheetBody>
          <RefundActions
            actorName={actorName}
            bookingContext={bookingId}
            permissions={permissions}
            refund={refund}
            reader={reader}
            onClose={() => setRefundId(undefined)}
          />
        </DashboardSheet>
      )}
    </section>
  );
}
