"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { Link } from "@/i18n/navigation";
import { PageError } from "@/components/shared/page-error";
import { toast } from "@/components/ui/toast";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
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

  return (
    <DashboardSheet onClose={onClose}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetDescription>{t(kind)}</SheetDescription>
        <SheetTitle className="text-xl font-semibold break-all">
          {detail.data?.paymentCode && kind === "requests"
            ? detail.data.paymentCode
            : id}
        </SheetTitle>
      </SheetHeader>
      <div className="px-5 pb-6">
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
        ) : detail.isPending ? (
          <p role="status">{t("loading")}</p>
        ) : (
          <PaymentDetails
            key={id}
            onReissued={onReissued}
            record={detail.data}
            reader={reader}
            permissions={permissions}
          />
        )}
      </div>
    </DashboardSheet>
  );
}

export function PaymentDetails({
  record,
  onReissued,
  permissions = [],
  reader,
}: {
  record: PaymentRecord;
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
    [
      t(receipt ? "reconciliation" : "status"),
      t(receipt && record.cashVoided ? "cashVoided" : record.status),
    ],
  ];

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
      <dl className="divide-y rounded-lg border px-3">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="grid grid-cols-[minmax(6rem,0.8fr)_minmax(0,1.3fr)] items-baseline gap-3 py-2.5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words text-end font-medium">{value || "—"}</dd>
          </div>
        ))}
      </dl>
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
      <PaymentActions
        onReissued={onReissued}
        record={record}
        reader={reader}
        permissions={permissions}
      />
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

  if (receipt) {
    return overview;
  }

  return (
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
  );
}
