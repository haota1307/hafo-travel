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
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { Link } from "@/i18n/navigation";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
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
      ? record.referenceCode ||
        record.paymentCode ||
        record.bookingCode ||
        record.transactionId.slice(-8)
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
  const links = paymentLinks(record, permissions);
  const fields: [string, string | undefined][] = [
    [
      t("paymentCode"),
      [record.paymentCode, record.bookingCode ?? record.referenceId]
        .filter(Boolean)
        .join(" · "),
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
    fields.push([dashboard("transactionId"), record.transactionId]);
    fields.push([
      t("reconciliation"),
      t(record.cashVoided ? "cashVoided" : record.status),
    ]);
  }

  if (receipt && record.method === "cash") {
    fields.push(
      [t("collectedBy"), record.collectedBy],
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
      fields.push([t("collectedBy"), record.createdBy]);
    } else {
      fields.push(
        [t("createdBy"), record.createdBy],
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
      {links.booking && (
        <Link className="text-primary underline" href={links.booking}>
          {t("viewBooking")} · {record.bookingCode}
        </Link>
      )}
      {links.request && (
        <Link className="text-primary underline" href={links.request}>
          {t("viewRequest")} · {record.paymentCode}
        </Link>
      )}
      {!receipt && <PaymentQr payment={record} />}
      <DetailList items={fields.map(([label, value]) => ({ label, value }))} />
      {record.method === "cash" &&
        record.paymentId &&
        canViewRequests &&
        canViewReceipts &&
        (!receipt || record.cashVoided) && (
          <PaymentActivity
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
              {t("handledBy")} · {record.reconciliation.actorUserId}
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
