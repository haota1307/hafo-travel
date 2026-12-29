"use client";

import { ArrowLeft } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { isBookingPaymentOverdue } from "@/features/bookings/booking-payment-deadline";
import { PublicButton } from "@/features/public-site/components/public-button";
import { Link } from "@/i18n/navigation";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import { useCustomerBooking } from "../customer-bookings.queries";
import { DepartureMeetingDetails } from "@/features/departure-operations/components/departure-meeting-details";
import type { CustomerBookingDetail } from "../customer-bookings.schema";
import { CustomerBookingDepartureChange } from "./customer-booking-departure-change";
import { CustomerBookingCancellation } from "./customer-booking-cancellation";
import {
  BookingContactForm,
  BookingPassengersForm,
} from "./customer-booking-edit-forms";
import { CustomerBookingPaymentContinuation } from "./customer-booking-payment-continuation";
import { CustomerBookingTransferReview } from "./customer-booking-transfer-review";
import { CustomerBookingReview } from "./customer-booking-review";

const paymentTones = {
  not_required: "neutral",
  unpaid: "warning",
  partial: "info",
  paid: "success",
  overpaid: "error",
} as const;

const refundTones = {
  not_refunded: "neutral",
  partially_refunded: "info",
  fully_refunded: "success",
} as const;

function BookingPaymentSummary({
  booking,
}: {
  booking: CustomerBookingDetail;
}) {
  const t = useTranslations("customerBookings.detail");
  const format = useFormatter();
  const now = useNow({ updateInterval: 1000 });
  const money = (amount: number) => format.number(amount, vndFormatOptions);
  const paymentBalance =
    booking.status === "cancelled"
      ? booking.paidVnd
      : booking.paidVnd - booking.refundedVnd;
  const prices = [
    {
      group: "adult",
      count: booking.adultCount,
      unitPrice: booking.adultPriceVnd,
    },
    {
      group: "child",
      count: booking.childCount,
      unitPrice: booking.childPriceVnd,
    },
    {
      group: "infant",
      count: booking.infantCount,
      unitPrice: booking.infantPriceVnd,
    },
  ] as const;

  return (
    <Card id="payment" className="scroll-mt-24">
      <CardHeader className="gap-2">
        <h2 className="h4 text-lg">{t("cost")}</h2>
        <p className="text-muted-foreground">
          {t("paymentStatusLabel")}{" "}
          <StatusBadge tone={paymentTones[booking.paymentStatus]}>
            {t(`paymentStatus.${booking.paymentStatus}`)}
          </StatusBadge>
        </p>
      </CardHeader>
      <CardContent className="grid gap-5">
        {isBookingPaymentOverdue(booking, now) && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t("paymentOverdue")}
          </p>
        )}
        <dl className="grid gap-2">
          {prices.map(
            ({ group, count, unitPrice }) =>
              count > 0 &&
              unitPrice !== undefined && (
                <div
                  key={group}
                  className="flex flex-wrap justify-between gap-x-3"
                >
                  <dt className="text-muted-foreground">
                    {t(`ageGroup.${group}`)} × {format.number(count)}
                  </dt>
                  <dd>{money(unitPrice * count)}</dd>
                </div>
              ),
          )}
          {!!booking.discountVnd && (
            <div className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted-foreground">{t("discount")}</dt>
              <dd>{money(-booking.discountVnd)}</dd>
            </div>
          )}
          {!!booking.surchargeVnd && (
            <div className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted-foreground">{t("surcharge")}</dt>
              <dd>{money(booking.surchargeVnd)}</dd>
            </div>
          )}
          <div className="mt-1 flex flex-wrap justify-between gap-x-3 border-t border-border pt-3 font-semibold">
            <dt>{t("total")}</dt>
            <dd>{money(booking.totalVnd)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3">
            <dt>{t("paid")}</dt>
            <dd>{money(booking.paidVnd)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3">
            <dt>{t("refunded")}</dt>
            <dd>{money(booking.refundedVnd)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 font-semibold">
            <dt>{t("remaining")}</dt>
            <dd>{money(booking.remainingVnd)}</dd>
          </div>
          {booking.paymentStatus === "overpaid" && (
            <div className="flex flex-wrap justify-between gap-x-3">
              <dt>{t("overpaid")}</dt>
              <dd>{money(paymentBalance - booking.totalVnd)}</dd>
            </div>
          )}
        </dl>
        {booking.status === "confirmed" &&
          booking.paymentStatus === "overpaid" && (
            <p className="text-sm">
              <Link href="/contacts" className="underline">
                {t("overpaymentSupport")}
              </Link>
            </p>
          )}
        <section className="grid gap-2 border-t border-border pt-4">
          <h3 className="font-semibold">{t("payments")}</h3>
          {booking.payments.length ? (
            <ul className="grid gap-2">
              {booking.payments.map(({ paymentType, amountVnd }, index) => (
                <li
                  key={index}
                  className="flex flex-wrap justify-between gap-x-3"
                >
                  <span>{t(`paymentType.${paymentType}`)}</span>
                  <span>{money(amountVnd)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{t("noPayments")}</p>
          )}
        </section>
        <section
          aria-labelledby="customer-refund-history"
          className="grid gap-2 border-t border-border pt-4"
        >
          <h3 id="customer-refund-history" className="font-semibold">
            {t("refunds")}
          </h3>
          <div>
            <StatusBadge tone={refundTones[booking.refundStatus]}>
              {t(`refundStatus.${booking.refundStatus}`)}
            </StatusBadge>
          </div>
          {booking.refunds.length > 0 && (
            <ul className="grid gap-2">
              {booking.refunds.map(
                ({ code, amountVnd, occurredAt, method }) => (
                  <li
                    id={"refund-" + code}
                    key={code}
                    className="grid gap-1 scroll-mt-28"
                  >
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <span>{code}</span>
                      <span>{money(amountVnd)}</span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
                      <span>{t(`refundMethod.${method}`)}</span>
                      <time dateTime={occurredAt}>
                        {format.dateTime(new Date(occurredAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Ho_Chi_Minh",
                        })}
                      </time>
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

function BookingDetails({
  booking,
  userId,
  backLink,
}: {
  booking: CustomerBookingDetail;
  userId: string;
  backLink: ReactNode;
}) {
  const t = useTranslations("customerBookings.detail");
  const phases = useTranslations("customerBookings.tabs");
  const statuses = useTranslations("customerBookings.status");
  const format = useFormatter();
  const [editSection, setEditSection] = useState<"contact" | "passengers">();
  const closeEdit = () => setEditSection(undefined);
  const requestPending = booking.customerRequest?.status === "pending";
  const canEditDetails = booking.canEditDetails && !requestPending;
  const canEditPassengers = booking.canEditPassengers && !requestPending;
  const editingContact = canEditDetails && editSection === "contact";
  const editingPassengers = canEditPassengers && editSection === "passengers";
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T00:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const dateTime = (value: string) =>
    format.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Ho_Chi_Minh",
    });
  const guestCount =
    booking.adultCount + booking.childCount + booking.infantCount;

  return (
    <>
      <header className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:gap-x-4">
        {backLink}
        <h1 className="text-2xl font-semibold tracking-tight wrap-break-word sm:text-3xl">
          <span className="whitespace-nowrap">
            {t("code", { code: booking.code })}
            <span aria-hidden="true">{" / "}</span>
          </span>{" "}
          {booking.tourTitle}
        </h1>
        <div className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="sr-only">{t("bookingStatusLabel")}</span>
          <StatusBadge
            tone={
              booking.status === "confirmed"
                ? "success"
                : booking.status === "pending"
                  ? "warning"
                  : "error"
            }
          >
            {statuses(booking.status)}
          </StatusBadge>
          {booking.tripPhase && (
            <StatusBadge tone="info">{phases(booking.tripPhase)}</StatusBadge>
          )}
          {booking.holdExpiresAt && (
            <p className="text-sm text-muted-foreground">
              {t("holdExpiresAt")}{" "}
              <time className="font-semibold" dateTime={booking.holdExpiresAt}>
                {dateTime(booking.holdExpiresAt)}
              </time>
            </p>
          )}
        </div>
      </header>
      {!requestPending &&
      booking.status !== "cancelled" &&
      booking.remainingVnd > 0 ? (
        <CustomerBookingPaymentContinuation booking={booking} userId={userId} />
      ) : booking.transferNeedsReview ? (
        <CustomerBookingTransferReview code={booking.code} />
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid min-w-0 gap-5">
          {(booking.canReview || booking.review) && (
            <CustomerBookingReview booking={booking} userId={userId} />
          )}
          <Card>
            <CardHeader>
              <h2 id="itinerary" className="h4 scroll-mt-28 text-lg">
                {t("itinerary")}
              </h2>
            </CardHeader>
            <CardContent className="grid gap-4">
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">
                    {t("departureDate")}
                  </dt>
                  <dd>
                    <time dateTime={booking.departureDate}>
                      {date(booking.departureDate)}
                    </time>
                  </dd>
                </div>
                {booking.endDate && (
                  <div>
                    <dt className="text-muted-foreground">{t("endDate")}</dt>
                    <dd>
                      <time dateTime={booking.endDate}>
                        {date(booking.endDate)}
                      </time>
                    </dd>
                  </div>
                )}
              </dl>
              <DepartureMeetingDetails meeting={booking.meeting} />
              {booking.itinerary.length > 0 && (
                <ul className="grid divide-y divide-border border-t border-border">
                  {booking.itinerary.map(({ title, description }, index) => (
                    <li key={index} className="grid gap-1 py-3 wrap-break-word">
                      {title && <h3 className="font-semibold">{title}</h3>}
                      {description && (
                        <p className="whitespace-pre-line">{description}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="h4 text-lg">{t("booker")}</h2>
              {canEditDetails && !editingContact && (
                <PublicButton
                  type="button"
                  variant="outline"
                  withArrow={false}
                  disabled={editingPassengers}
                  onClick={() => setEditSection("contact")}
                >
                  {t("edit.contact")}
                </PublicButton>
              )}
            </CardHeader>
            <CardContent className="grid gap-1 wrap-break-word">
              {editingContact ? (
                <BookingContactForm
                  booking={booking}
                  userId={userId}
                  close={closeEdit}
                />
              ) : (
                <>
                  <p className="font-semibold">{booking.name}</p>
                  {booking.email && <p>{booking.email}</p>}
                  {booking.phoneNumber && <p>{booking.phoneNumber}</p>}
                </>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="h4 text-lg">{t("passengers")}</h2>
                {canEditPassengers && !editingPassengers && (
                  <PublicButton
                    type="button"
                    variant="outline"
                    withArrow={false}
                    disabled={editingContact}
                    onClick={() => setEditSection("passengers")}
                  >
                    {t("edit.passengers")}
                  </PublicButton>
                )}
              </div>
              {!editingPassengers && (
                <p className="text-muted-foreground">
                  {t("passengerProgress", {
                    count: booking.passengers.length,
                    total: guestCount,
                  })}
                </p>
              )}
            </CardHeader>
            {editingPassengers ? (
              <CardContent>
                <BookingPassengersForm
                  booking={booking}
                  userId={userId}
                  close={closeEdit}
                />
              </CardContent>
            ) : (
              booking.passengers.length > 0 && (
                <CardContent>
                  <ul className="grid divide-y divide-border">
                    {booking.passengers.map((passenger, index) => (
                      <li
                        key={index}
                        className="grid gap-1 py-2 wrap-break-word"
                      >
                        <p className="flex flex-wrap items-center gap-2">
                          <strong>{passenger.name}</strong>
                          <Badge variant="outline">
                            {t(`ageGroup.${passenger.ageGroup}`)}
                          </Badge>
                        </p>
                        {passenger.note && (
                          <p className="whitespace-pre-wrap">
                            {passenger.note}
                          </p>
                        )}
                        <p className="flex flex-wrap gap-x-3 text-muted-foreground">
                          {passenger.dateOfBirth && (
                            <time dateTime={passenger.dateOfBirth}>
                              {date(passenger.dateOfBirth)}
                            </time>
                          )}
                          {passenger.gender && (
                            <span>{t(`gender.${passenger.gender}`)}</span>
                          )}
                          {passenger.phoneNumber && (
                            <span>{passenger.phoneNumber}</span>
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              )
            )}
          </Card>
          {booking.history.length > 0 && (
            <Card>
              <CardHeader>
                <h2 className="h4 text-lg">{t("history")}</h2>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-3">
                  {booking.history.map(({ action, createdAt }, index) => (
                    <li
                      key={index}
                      className="flex flex-wrap justify-between gap-x-3"
                    >
                      <span>{t(`historyAction.${action}`)}</span>
                      <time
                        dateTime={createdAt}
                        className="text-muted-foreground"
                      >
                        {dateTime(createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
        <aside className="grid min-w-0 justify-items-stretch gap-4">
          <BookingPaymentSummary booking={booking} />
          <CustomerBookingCancellation booking={booking} userId={userId} />
          <CustomerBookingDepartureChange booking={booking} userId={userId} />
          {!canEditPassengers && !requestPending && (
            <p className="text-sm text-muted-foreground">
              {t(canEditDetails ? "edit.passengerSupport" : "edit.support")}
            </p>
          )}
          <PublicButton href="/contacts">{t("support")}</PublicButton>
        </aside>
      </div>
    </>
  );
}

export function CustomerBookingDetailScreen({
  id,
  userId,
}: {
  id: string;
  userId: string;
}) {
  const t = useTranslations("customerBookings");
  const detail = useCustomerBooking(userId, id);
  const missing =
    detail.error instanceof HttpError && detail.error.status === 404;
  const backLink = (
    <Button
      nativeButton={false}
      render={
        <Link
          href={
            detail.data?.status === "cancelled"
              ? "/account?bookings=cancelled#booked-tours"
              : "/account#booked-tours"
          }
        />
      }
      aria-label={t("title")}
      variant="outline"
      size="icon"
      className="rounded-full"
    >
      <ArrowLeft aria-hidden="true" />
    </Button>
  );

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 sm:px-6 sm:py-14">
      {(detail.isPending || missing || !detail.data) && backLink}
      {detail.isPending ? (
        <p role="status" className="py-8 text-muted-foreground">
          {t("detail.loading")}
        </p>
      ) : missing ? (
        <p role="alert" className="py-8">
          {t("detail.missing")}
        </p>
      ) : detail.data ? (
        <BookingDetails
          key={id}
          booking={detail.data}
          userId={userId}
          backLink={backLink}
        />
      ) : (
        <div className="grid justify-items-start gap-3 py-6">
          <p role="alert">{t("detail.loadError")}</p>
          <PublicButton
            type="button"
            variant="outline"
            withArrow={false}
            disabled={detail.isFetching}
            onClick={() => detail.refetch()}
          >
            {t("retry")}
          </PublicButton>
        </div>
      )}
    </div>
  );
}
