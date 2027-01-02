"use client";

import { HttpError } from "@/lib/http";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Download } from "lucide-react";
import Image from "next/image";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { PublicButton } from "@/features/public-site/components/public-button";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { customerBookingsApi } from "../customer-bookings.api";
import { useCustomerBookingPayment } from "../customer-bookings.queries";
import {
  isBookingPaymentInProgress,
  type CustomerBookingPayment,
} from "../customer-bookings.schema";
import { CustomerBookingTransferReview } from "./customer-booking-transfer-review";

function countdown(deadline: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));

  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function CustomerTransfer({
  booking,
  payment,
  onCopy,
  children,
}: CustomerBookingPayment & {
  onCopy: (value: string) => Promise<void>;
  children: ReactNode;
}) {
  const t = useTranslations("publicSite.booking");
  const locale = useLocale();
  const now = useNow({ updateInterval: 1000 }).getTime();
  const [imageFailed, setImageFailed] = useState(false);
  const holding = booking.status === "pending";
  const holdTime = countdown(booking.holdExpiresAt, now);
  const qrTime = countdown(payment.expiresAt, now);
  const transfer = payment.transfer;
  const isMock = transfer?.bankCode === "MOCK";
  const pending = payment.status === "PENDING";
  const ready =
    pending &&
    transfer &&
    qrTime !== "00:00" &&
    (!holding || holdTime !== "00:00");
  const qrUrl = customerBookingsApi.paymentQrUrl(
    booking.id,
    payment.id,
    locale,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground tabular-nums">
        {holding && (
          <p role="timer">{t("holdCountdown", { time: holdTime })}</p>
        )}
        {pending && (
          <p role="timer">
            {t(isMock ? "paymentCountdown" : "qrCountdown", { time: qrTime })}
          </p>
        )}
      </div>
      {isMock ? (
        <p role="status" className="rounded-xl border bg-muted p-4 text-sm">
          {t("mockPaymentNotice", { code: payment.code })}
        </p>
      ) : ready ? (
        <div className="grid items-start gap-5 border-t border-border pt-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-7">
          <div className="grid justify-items-center sm:justify-items-start">
            {imageFailed ? (
              <p role="alert" className="text-sm text-destructive">
                {t("qrImageFailed")}
              </p>
            ) : (
              <Image
                src={qrUrl}
                alt={t("qrImage")}
                width={240}
                height={240}
                unoptimized
                className="h-auto w-full max-w-60 rounded-lg border bg-white"
                onError={() => setImageFailed(true)}
              />
            )}
          </div>
          <dl className="min-w-0 divide-y divide-border">
            {(
              [
                ["bank", transfer.bankCode, transfer.bankCode],
                ["accountName", transfer.accountName, transfer.accountName],
                [
                  "accountNumber",
                  transfer.accountNumber,
                  transfer.accountNumber,
                ],
                ["transferContent", transfer.content, transfer.content],
              ] as const
            ).map(([key, display, value]) => (
              <div
                key={key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-2.5 first:pt-0"
              >
                <dt className="text-sm text-muted-foreground">{t(key)}</dt>
                <dd className="col-start-1 min-w-0 font-medium break-words">
                  {display}
                </dd>
                <PublicButton
                  type="button"
                  aria-label={t("copyField", { field: t(key) })}
                  size="icon"
                  variant="ghost"
                  withArrow={false}
                  className="col-start-2 row-span-2 row-start-1"
                  onClick={() => void onCopy(value)}
                >
                  <Copy aria-hidden="true" />
                </PublicButton>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p role="status">
          {t(
            payment.status === "PROCESSING"
              ? "paymentProcessing"
              : "qrUnavailable",
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {ready && !isMock && !imageFailed && (
          <a
            className={buttonVariants({
              variant: "outline",
              className: "rounded-full",
            })}
            href={qrUrl}
            download={payment.code}
          >
            <Download aria-hidden="true" />
            {t("downloadQr")}
          </a>
        )}
      </div>
    </div>
  );
}

export function CustomerBookingPaymentTracker({
  initialPayment,
  userId,
  placement = "checkout",
  onStatusChange,
}: {
  initialPayment: CustomerBookingPayment;
  userId: string;
  placement?: "checkout" | "booking-detail";
  onStatusChange?: (
    status: CustomerBookingPayment["payment"]["status"],
  ) => void;
}) {
  const t = useTranslations("publicSite.booking");
  const format = useFormatter();
  const queryClient = useQueryClient();
  const status = useCustomerBookingPayment(initialPayment, userId);
  const { booking, payment, transferNeedsReview } = status.data;
  const succeeded = payment.status === "SUCCEEDED";
  const ongoing = isBookingPaymentInProgress(payment.status);
  const isCheckout = placement === "checkout";
  const remaining = ongoing
    ? Math.max(0, booking.remainingVnd - payment.amountVnd)
    : booking.remainingVnd;
  const totals = [
    {
      label: ongoing
        ? "transferAmount"
        : succeeded
          ? "paymentReceived"
          : "transferAmount",
      amount: payment.amountVnd,
    },
    ...(!ongoing || (isCheckout && payment.amountVnd !== booking.totalVnd)
      ? [{ label: "bookingTotal" as const, amount: booking.totalVnd }]
      : []),
    {
      label: ongoing ? "projectedBalance" : "bookingBalance",
      amount: remaining,
    },
  ] as const;
  const Heading = isCheckout ? "h1" : "h2";

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.add({ type: "success", title: t("transferCopied") });
    } catch {
      toast.add({ type: "error", title: t("transferCopyFailed") });
    }
  }

  useEffect(() => {
    if (succeeded) {
      void queryClient.invalidateQueries({
        queryKey: ["customer-bookings", userId],
      });
    }
  }, [queryClient, succeeded, userId]);

  useEffect(() => {
    onStatusChange?.(payment.status);
  }, [onStatusChange, payment.status]);

  if (status.isError && ongoing) {
    return (
      <p role="status">
        {t(
          status.error instanceof HttpError && status.error.status === 409
            ? "updatingFare"
            : "paymentCheckFailed",
        )}
      </p>
    );
  }

  return (
    <section className="space-y-5">
      <div className="space-y-2">
        <Heading className="h4" role="status">
          {t(
            succeeded
              ? "paymentSucceeded"
              : ongoing
                ? "payByQr"
                : "paymentEnded",
          )}
        </Heading>
        {isCheckout && (
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold">
              {t("bookingCode", { code: booking.code })}
            </span>
            <span className="text-muted-foreground">
              {booking.tourTitle} ·{" "}
              <time dateTime={booking.departureDate}>
                {formatDateOnly(booking.departureDate)}
              </time>
            </span>
          </p>
        )}
      </div>
      {transferNeedsReview && (
        <CustomerBookingTransferReview code={booking.code} />
      )}
      <dl className="flex flex-wrap items-end gap-x-8 gap-y-3">
        {totals.map(({ label, amount }) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{t(label)}</dt>
            <dd className="flex flex-wrap items-center gap-1 font-semibold">
              <span
                className={
                  ongoing && label === "transferAmount"
                    ? "text-2xl tracking-tight text-primary"
                    : undefined
                }
              >
                {format.number(amount, vndFormatOptions)}
              </span>
              {label === "transferAmount" &&
                payment.status === "PENDING" &&
                payment.transfer &&
                payment.transfer.bankCode !== "MOCK" && (
                  <PublicButton
                    type="button"
                    aria-label={t("copyField", { field: t(label) })}
                    size="icon-sm"
                    variant="ghost"
                    withArrow={false}
                    onClick={() => void copy(String(amount))}
                  >
                    <Copy aria-hidden="true" />
                  </PublicButton>
                )}
            </dd>
          </div>
        ))}
      </dl>
      {ongoing ? (
        <>
          <CustomerTransfer
            key={payment.id}
            booking={booking}
            payment={payment}
            onCopy={copy}
          >
            <PublicButton
              type="button"
              withArrow={false}
              disabled={status.isFetching}
              onClick={() => void status.refetch()}
            >
              {t("checkPayment")}
            </PublicButton>
          </CustomerTransfer>
          {status.isError && <p role="alert">{t("paymentCheckFailed")}</p>}
        </>
      ) : (
        <>
          {!succeeded && (
            <p role="status">
              {t(
                booking.status === "cancelled"
                  ? "bookingExpired"
                  : "qrUnavailable",
              )}
            </p>
          )}
          {isCheckout && (
            <PublicButton href={`/account/bookings/${booking.id}`}>
              {t("seeBooking")}
            </PublicButton>
          )}
        </>
      )}
    </section>
  );
}
