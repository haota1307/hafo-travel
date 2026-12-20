"use client";

import { useFormatter, useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { dashboardPath } from "@/features/dashboard/sections";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import { usePaymentActivity, type PaymentReader } from "../payments.queries";

export function PaymentActivity({
  reader,
  paymentId,
  tab,
}: {
  reader: PaymentReader;
  paymentId: string;
  tab: "transactions" | "history" | "cash" | "void";
}) {
  const t = useTranslations("dashboard.payment");
  const format = useFormatter();
  const activity = usePaymentActivity(reader, paymentId);

  if (activity.isPending) {
    return <p role="status">{t("loading")}</p>;
  }

  if (activity.isError) {
    return (
      <PageError
        status={
          activity.error instanceof HttpError
            ? activity.error.status
            : undefined
        }
        onRetry={() => activity.refetch()}
        retrying={activity.isFetching}
      />
    );
  }

  const { history, transactions } = activity.data;
  const receipt = transactions.find((item) => item.method === "cash");

  if (tab === "cash" || tab === "void") {
    const cancellation = history.find(
      (entry) =>
        entry.paymentCode === receipt?.paymentCode &&
        entry.action === "CANCELLED",
    );

    if (!receipt) {
      return null;
    }

    return (
      <div className="grid gap-2 rounded-lg border p-3">
        {tab === "cash" && (
          <p>
            {t("occurredAt")} · {formatDateTime(receipt.occurredAt)}
          </p>
        )}
        {tab === "cash" && receipt.note && (
          <p className="whitespace-pre-wrap wrap-anywhere">
            {t("note")} · {receipt.note}
          </p>
        )}
        {cancellation && (
          <>
            <p>
              {t("voidedBy")} · {cancellation.actorUserId}
            </p>
            <p>
              {t("voidedAt")} · {formatDateTime(cancellation.performedAt)}
            </p>
            <p className="whitespace-pre-wrap wrap-anywhere">
              {t("cancelReason")} · {cancellation.reason}
            </p>
          </>
        )}
      </div>
    );
  }

  if (tab === "history") {
    const labels = {
      CREATED: "created",
      REISSUED: "reissued",
      SUCCEEDED: "SUCCEEDED",
      CANCELLED: "CANCELLED",
      EXPIRED: "EXPIRED",
    } as const;
    const cashLabels = {
      ...labels,
      SUCCEEDED: "cashRecorded",
      CANCELLED: "cashVoided",
    } as const;

    return (
      <ol className="divide-y rounded-lg border px-3">
        {history.map(
          ({ action, performedAt, paymentCode, actorUserId, reason }) => (
            <li key={paymentCode + action} className="grid gap-1 py-3">
              <p className="font-medium">
                {paymentCode} ·{" "}
                {t(
                  paymentCode === receipt?.paymentCode
                    ? cashLabels[action]
                    : labels[action],
                )}
              </p>
              <p className="text-muted-foreground">
                {formatDateTime(performedAt)} · {actorUserId ?? t("system")}
              </p>
              {reason && (
                <p className="whitespace-pre-wrap wrap-anywhere">
                  {t.has(`reasons.${reason}`) ? t(`reasons.${reason}`) : reason}
                </p>
              )}
            </li>
          ),
        )}
      </ol>
    );
  }

  if (!transactions.length) {
    return <p className="text-muted-foreground">{t("emptyTransactions")}</p>;
  }

  return (
    <ol className="divide-y rounded-lg border px-3">
      {transactions.map((transfer) => (
        <li className="grid gap-1 py-3" key={transfer.transactionId}>
          <Link
            className="font-medium text-primary underline"
            href={dashboardPath("transactions", transfer.transactionId)}
          >
            {format.number(transfer.amount, vndFormatOptions)} ·{" "}
            {transfer.referenceCode ||
              transfer.providerTransactionId ||
              transfer.transactionId}
          </Link>
          <p className="text-muted-foreground">
            {formatDateTime(transfer.occurredAt)} ·{" "}
            {t(transfer.cashVoided ? "cashVoided" : transfer.status)}
          </p>
          {transfer.reason && <p>{t(`reasons.${transfer.reason}`)}</p>}
        </li>
      ))}
    </ol>
  );
}
