"use client";

import { DetailList } from "@/features/dashboard/components/dashboard-sheet";
import { useFormatter, useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import { Link } from "@/i18n/navigation";
import { useAccountNames } from "@/features/users/use-account-names";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";

import { RefundAttachmentTable } from "./refund-attachment-table";
import { type ReactNode } from "react";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { Refund } from "../refunds.schema";

export function RefundStatusBadge({ refund }: { refund: Refund }) {
  const t = useTranslations("dashboard.refund");

  return (
    <StatusBadge tone={refund.voidedAt ? "neutral" : "success"}>
      {t(refund.voidedAt ? "voided" : "active")}
    </StatusBadge>
  );
}

export function RefundDetails({
  actorName,
  refund,
  reader,
  permissions,
  bookingContext,
}: {
  refund: Refund;
  actorName?: string;
  reader: BookingReader;
  permissions: string[];
  bookingContext?: string;
}) {
  const t = useTranslations("dashboard.refund");
  const format = useFormatter();
  const bookings = usePagePermissions("bookings", permissions);
  const payment = useTranslations("dashboard.payment");
  const staff = useAccountNames(reader.actorId, actorName, permissions, [
    refund.createdBy,
    ...(refund.voidedBy ? [refund.voidedBy] : []),
    ...refund.attachments.map((file) => file.uploadedBy),
  ]);
  const fields: [string, ReactNode][] = [
    [
      t("booking"),
      bookings.canView && !bookingContext ? (
        <Link
          className="hover:text-table-action focus-visible:text-table-action"
          aria-label={payment("viewBooking") + " " + refund.bookingCode}
          href={{
            pathname: "/dashboard/bookings",
            query: { record: refund.bookingId },
          }}
        >
          {refund.bookingCode}
        </Link>
      ) : (
        refund.bookingCode
      ),
    ],
    [t("customerName"), refund.customerName],
    [t("tourTitle"), refund.tourTitle],
    [t("amount"), format.number(refund.amount, vndFormatOptions)],
    [t("method"), t(refund.method)],
    [t("bankReference"), refund.bankReference],

    [t("occurredAt"), formatDateTime(refund.occurredAt)],
    [t("reason"), t(refund.reason)],
    [t("reasonDetail"), refund.reasonDetail],
    [t("note"), refund.note],
    [t("createdBy"), staff.render(refund.createdBy)],
    [t("createdAt"), formatDateTime(refund.createdAt)],
    [t("voidedBy"), refund.voidedBy && staff.render(refund.voidedBy)],
    [t("voidedAt"), refund.voidedAt ? formatDateTime(refund.voidedAt) : null],
    [t("voidReason"), refund.voidReason],
  ];

  return (
    <>
      <DetailList
        items={fields
          .filter(([, value]) => Boolean(value))
          .map(([label, value]) => ({ label, value }))}
      />
      {refund.attachments.length > 0 && (
        <RefundAttachmentTable
          refund={refund}
          reader={reader}
          permissions={permissions}
          bookingContext={bookingContext}
          renderStaff={staff.render}
        />
      )}
    </>
  );
}
