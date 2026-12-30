"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { StatusBadge } from "@/components/shared/status-badge";
import { useFormatter, useTranslations } from "next-intl";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useOperationProgress } from "@/features/sagas/sagas.queries";
import { OperationProgress } from "@/features/sagas/components/operation-progress";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import type { ReactNode } from "react";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import { HttpError } from "@/lib/http";
import { useAccountNames } from "@/features/users/use-account-names";
import { formatDateTime } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";

import { usePaymentDetail, type PaymentReader } from "../payments.queries";
import type { PaymentRecord, PaymentKind } from "../payments.schema";
import { PaymentActivity } from "./payment-activity";
import { PaymentActions, paymentLinks } from "./payment-actions";
import { PaymentQr } from "./payment-qr";

export function PaymentSheet({
  permissions,
  reader,
  kind,
  id,
  onClose,
  onReissued,
}: {
  permissions: string[];
  reader: PaymentReader;
  kind: PaymentKind;
  id: string;
  onClose: () => void;
  onReissued: (id: string) => void;
}) {
  const t = useTranslations("dashboard.payment");
  const detail = usePaymentDetail(reader, kind, id, (code) => {
    toast.add({ type: "success", title: t("paymentReceived", { code }) });
  });

  const record = detail.data;
  const title =
    record && "transactionId" in record
      ? record.transactionId
      : record?.paymentCode;

  return (
    <DashboardSheet onClose={onClose}>
      <DashboardSheetHeader
        description={t(kind)}
        title={title || t(kind)}
        badge={detail.data && <PaymentStatusBadge record={detail.data} />}
      />
      {detail.isSuccess ? (
        <PaymentDetails
          key={id}
          onClose={onClose}
          onReissued={onReissued}
          record={detail.data}
          reader={reader}
          permissions={permissions}
        />
      ) : (
        <>
          <DashboardSheetBody>
            {detail.isError ? (
              <PageError
                status={
                  detail.error instanceof HttpError
                    ? detail.error.status
                    : undefined
                }
                onRetry={() => detail.refetch()}
                retrying={detail.isFetching}
              />
            ) : (
              <p role="status">{t("loading")}</p>
            )}
          </DashboardSheetBody>
          <DashboardSheetFooter onClose={onClose} />
        </>
      )}
    </DashboardSheet>
  );
}

export function PaymentStatusBadge({ record }: { record: PaymentRecord }) {
  const t = useTranslations("dashboard.payment");
  const tones = {
    PENDING: "warning",
    SUCCEEDED: "success",
    CANCELLED: "error",
    EXPIRED: "neutral",
    MATCHED: "success",
    RECONCILIATION_REQUIRED: "warning",
    RECONCILED: "info",
  } as const;
  const voided = "cashVoided" in record && record.cashVoided;

  return (
    <StatusBadge tone={voided ? "error" : tones[record.status]}>
      {t(voided ? "cashVoided" : record.status)}
    </StatusBadge>
  );
}

export function PaymentDetails({
  record,
  onClose,
  onReissued,
  permissions = [],
  reader,
}: {
  record: PaymentRecord;
  onClose?: () => void;
  onReissued?: (id: string) => void;
  permissions?: string[];
  reader: PaymentReader;
}) {
  const t = useTranslations("dashboard.payment");
  const dashboard = useTranslations("dashboard");
  const format = useFormatter();
  const receipt = "transactionId" in record;
  const canViewReceipts = usePagePermissions(
    "transactions",
    permissions,
  ).canView;
  const canViewRequests = usePagePermissions("payments", permissions).canView;
  const progress = useOperationProgress(
    "payments",
    canViewRequests && !receipt ? record.paymentId : undefined,
    reader,
    permissions,
  );

  const links = paymentLinks(record, permissions);
  const accounts = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    receipt
      ? [record.collectedBy, record.reconciliation?.actorUserId]
      : [record.createdBy],
    !receipt && record.method !== "cash",
  );
  const creator = (id?: string) =>
    id === "system" ? t("system") : accounts.label(id);
  const paymentCode = record.paymentCode || (links.request && t("requests"));
  const bookingCode = record.bookingCode || record.referenceId;
  const fields: [string, ReactNode][] = [
    [
      t("paymentCode"),
      paymentCode || bookingCode ? (
        <>
          {paymentCode && (
            <DashboardRecordLink
              href={links.request}
              label={t("viewRequest") + " " + paymentCode}
            >
              {paymentCode}
            </DashboardRecordLink>
          )}
          {paymentCode && bookingCode && " · "}
          {bookingCode && (
            <DashboardRecordLink
              href={links.booking}
              label={t("viewBooking") + " " + bookingCode}
            >
              {bookingCode}
            </DashboardRecordLink>
          )}
        </>
      ) : null,
    ],
    [t("name"), record.customerName],
    [
      dashboard("fields.method"),
      dashboard(
        "method" in record && record.method === "cash"
          ? "methods.cash"
          : "methods.transfer",
      ),
    ],
    [
      receipt ? t("receivedAmount") : dashboard("fields.amount"),
      format.number(record.amount, vndFormatOptions),
    ],
    [
      t(receipt ? "occurredAt" : "createdAt"),
      formatDateTime(receipt ? record.occurredAt : record.createdAt),
    ],
  ];

  if (receipt) {
    fields.push([
      t("reconciliation"),
      t(record.cashVoided ? "cashVoided" : record.status),
    ]);
  }

  if (receipt && record.method === "cash") {
    fields.push(
      [t("collectedBy"), creator(record.collectedBy)],
      [t("note"), record.note],
    );
  } else if (receipt) {
    fields.push(
      [t("bankCode"), record.bankCode],
      [t("accountNumber"), record.accountNumber],
      [t("referenceCode"), record.referenceCode],
      [t("content"), record.content],
    );

    if (record.reason) {
      fields.push([t("receiptReason"), t(`reasons.${record.reason}`)]);
    }
  } else {
    fields.push([
      t("paymentType"),
      record.paymentType && t.has(record.paymentType)
        ? t(record.paymentType)
        : record.paymentType,
    ]);

    if (record.method === "cash") {
      fields.push([t("collectedBy"), creator(record.createdBy)]);
    } else {
      fields.push(
        [t("createdBy"), creator(record.createdBy)],
        [t("description"), record.description],
        [t("expiresAt"), formatDateTime(record.expiresAt)],
        [t("bankCode"), record.bankTransfer?.bankCode],
        [t("accountNumber"), record.bankTransfer?.accountNumber],
        [t("accountName"), record.bankTransfer?.accountName],
        [t("content"), record.bankTransfer?.transferContent],
      );
    }
  }

  const overview = (
    <div className="grid gap-4">
      {!receipt && <PaymentQr payment={record} />}
      <DetailList items={fields.map(([label, value]) => ({ label, value }))} />
      {record.method === "cash" &&
        record.paymentId &&
        canViewRequests &&
        canViewReceipts &&
        (!receipt || record.cashVoided) && (
          <PaymentActivity
            permissions={permissions}
            reader={reader}
            paymentId={record.paymentId}
            tab={receipt ? "void" : "cash"}
          />
        )}

      {receipt && record.reconciliation && (
        <section className="grid gap-2">
          <h3 className="font-medium">{t("history")}</h3>
          <div className="grid gap-1 rounded-lg border p-3">
            <p className="font-medium">
              {t(
                record.reconciliation.action === "CONFIRMED"
                  ? "linkedReceipt"
                  : "resolvedReceipt",
              )}
            </p>
            <p className="text-muted-foreground">
              {t("handledBy")} · {creator(record.reconciliation.actorUserId)}
            </p>
            <p className="text-muted-foreground">
              {t("handledAt")} ·{" "}
              {formatDateTime(record.reconciliation.performedAt)}
            </p>
            <p className="whitespace-pre-wrap wrap-anywhere">
              {t("reason")} · {record.reconciliation.reason}
            </p>
          </div>
        </section>
      )}
    </div>
  );

  return (
    <>
      <DashboardSheetBody>
        <OperationProgress items={progress.data} />
        {receipt ? (
          overview
        ) : (
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">{t("overview")}</TabsTrigger>
              {canViewReceipts && (
                <TabsTrigger value="transactions">{t("receipts")}</TabsTrigger>
              )}
              <TabsTrigger value="history">{t("history")}</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">{overview}</TabsContent>
            {(["transactions", "history"] as const)
              .filter((tab) => tab === "history" || canViewReceipts)
              .map((tab) => (
                <TabsContent key={tab} value={tab}>
                  <PaymentActivity
                    permissions={permissions}
                    tab={tab}
                    reader={reader}
                    paymentId={record.paymentId}
                  />
                </TabsContent>
              ))}
          </Tabs>
        )}
      </DashboardSheetBody>
      <PaymentActions
        onClose={onClose}
        onReissued={onReissued}
        record={record}
        reader={reader}
        permissions={permissions}
      />
    </>
  );
}
