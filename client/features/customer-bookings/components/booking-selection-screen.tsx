"use client";

import { useDiscardDialog } from "@/components/shared/use-discard-dialog";
import { useUnsavedNavigation } from "@/hooks/use-unsaved-navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { Session } from "@/features/auth/auth.schema";
import { PublicButton } from "@/features/public-site/components/public-button";
import type { PublicTourDetail } from "@/features/tours/tours.schema";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";
import { vndFormatOptions } from "@/lib/utils";
import {
  getBookingQuote,
  isBookingCapacityIssue,
  MAX_ONLINE_GUESTS,
  todayInVietnam,
  type BookingSelection,
} from "../booking-selection";
import {
  useCreateCustomerBooking,
  useCustomerBookings,
} from "../customer-bookings.queries";
import {
  BookingContactSchema,
  type CustomerBookingCreation,
  type CustomerBookingPaymentChoice,
} from "../customer-bookings.schema";
import { CustomerBookingCreated } from "./customer-booking-created";

const contactFields = [
  { name: "name", type: "text", autoComplete: "name", maxLength: 200 },
  { name: "email", type: "email", autoComplete: "email", maxLength: 254 },
  { name: "phoneNumber", type: "tel", autoComplete: "tel", maxLength: 40 },
] as const;

const steps = ["selectDeparture", "details", "payment"] as const;

function isDepartureUnavailable(error: unknown) {
  return (
    error instanceof HttpError &&
    ["BOOKING_DEPARTURE_UNAVAILABLE", "BOOKING_HOLD_INVALID"].includes(
      error.message,
    )
  );
}

export function BookingSelectionScreen({
  tour,
  selection,
  booker,
}: {
  tour: PublicTourDetail;
  selection?: BookingSelection;
  booker: Pick<
    Session["user"],
    "userId" | "fullName" | "email" | "phoneNumber"
  >;
}) {
  const t = useTranslations("publicSite.booking");
  const publicSite = useTranslations("publicSite");
  const departureText = useTranslations("publicSite.departureQuote");
  const format = useFormatter();
  const creation = useCreateCustomerBooking(booker.userId);
  const [result, setResult] = useState<CustomerBookingCreation>();
  const [paymentChoice, setPaymentChoice] =
    useState<CustomerBookingPaymentChoice>("deposit");
  const [allowAdditionalBooking, setAllowAdditionalBooking] = useState(false);
  const defaults = {
    name: booker.fullName,
    email: booker.email,
    phoneNumber: booker.phoneNumber ?? "",
    note: "",
  };
  const form = useForm({
    defaultValues: defaults,
    resolver: zodResolver(BookingContactSchema),
  });
  const { errors, isDirty } = form.formState;
  const original = tour.departures.find(
    ({ id }) => id === selection?.departureId,
  );
  const change = result && "quote" in result ? result.quote : undefined;
  const departure =
    original && change
      ? { ...original, ...change, priceVnd: change.adultPriceVnd }
      : original;
  const quote =
    selection && departure
      ? getBookingQuote(departure, selection, todayInVietnam())
      : undefined;
  const departureUnavailable = isDepartureUnavailable(creation.error);
  const issue = !selection
    ? "invalidSelection"
    : (quote?.issue ??
      (!departure || departureUnavailable
        ? "unavailableDeparture"
        : undefined));
  const capacityIssue = isBookingCapacityIssue(issue);
  const customerBookings = useCustomerBookings(booker.userId, capacityIssue);
  const existingHold = capacityIssue
    ? customerBookings.data?.items.find(
        (item) =>
          item.status === "pending" && item.departureId === departure?.id,
      )
    : undefined;
  const finished =
    result && "booking" in result && result.outcome !== "already_confirmed";
  const { request, dialog } = useDiscardDialog();
  useUnsavedNavigation(
    !finished && (isDirty || paymentChoice !== "deposit"),
    request,
  );

  const previous =
    result?.outcome === "already_confirmed" ? result.booking : undefined;
  const total = quote?.total;
  const displayTotal = finished ? result.booking.totalVnd : total;
  const canSubmit = !issue && total !== undefined;
  const primaryAction = creation.isPending
    ? "creating"
    : previous
      ? "bookAdditional"
      : "confirmBooking";
  const submit = form.handleSubmit((contact) => {
    if (!selection || !departure || !canSubmit || creation.isPending) {
      return;
    }

    const additional = allowAdditionalBooking || Boolean(previous);
    setAllowAdditionalBooking(additional);
    creation.mutate(
      {
        ...selection,
        ...contact,
        expectedAdultPriceVnd: departure.priceVnd,
        expectedChildPriceVnd: departure.childPriceVnd,
        expectedInfantPriceVnd: departure.infantPriceVnd,
        allowAdditionalBooking: additional,
        paymentChoice: total > BigInt(0) ? paymentChoice : undefined,
      },
      {
        onSuccess: setResult,
        onError: (error) => {
          if (isDepartureUnavailable(error)) {
            return;
          }

          const message =
            error instanceof HttpError && error.status === 401
              ? "createSessionExpired"
              : "createFailed";
          toast.add({ type: "error", title: t(message) });
        },
      },
    );
  });

  function guestGroupLabel(name: "adultCount" | "childCount" | "infantCount") {
    return (
      <dt>
        {departureText(name)}
        {!finished && tour.guestAgeRules && (
          <span className="block text-sm text-muted-foreground">
            {departureText(`${name}Age`, tour.guestAgeRules)}
          </span>
        )}
      </dt>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 px-5 pt-10 pb-36 sm:px-6 md:py-14">
      {dialog}
      <ol
        aria-label={t("progress")}
        className="grid grid-cols-3 gap-2 text-sm text-muted-foreground"
      >
        {steps.map((step, index) => (
          <li
            key={step}
            aria-current={
              step ===
              (finished && result.booking.status === "pending"
                ? "payment"
                : "details")
                ? "step"
                : undefined
            }
            className="border-b border-border pb-2 aria-[current=step]:border-primary aria-[current=step]:font-semibold aria-[current=step]:text-primary"
          >
            {index + 1}. {t(step)}
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:gap-10">
        {finished ? (
          <Card className="min-w-0">
            <CardContent>
              <CustomerBookingCreated
                key={result.booking.id}
                booking={result.booking}
                reopened={result.outcome === "reopened"}
                userId={booker.userId}
              />
            </CardContent>
          </Card>
        ) : (
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="h3">{t("details")}</h1>
              <PublicButton
                href={{ pathname: tour.publicPath, query: selection }}
                withArrow={false}
                variant="outline"
              >
                {t("changeSelection")}
              </PublicButton>
            </div>
            {existingHold && (
              <div role="status" className="space-y-3">
                <p>{t("bookingReopened")}</p>
                <p>{t("bookingCode", { code: existingHold.code })}</p>
                <PublicButton href={`/account/bookings/${existingHold.id}`}>
                  {t("continuePayment")}
                </PublicButton>
              </div>
            )}
            {!existingHold && issue && (
              <div role="status" className="space-y-3">
                <p>{t(issue, { limit: MAX_ONLINE_GUESTS })}</p>
                {capacityIssue && (
                  <p>
                    {departureText("availableSeats", {
                      count: departure?.remainingSeats ?? 0,
                    })}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <PublicButton
                    href={{
                      pathname: "/contacts",
                      query: { retreat: tour.slug },
                    }}
                  >
                    {t("contact")}
                  </PublicButton>
                  <PublicButton
                    href="/account?bookings=pending"
                    variant="outline"
                  >
                    {t("openPendingBookings")}
                  </PublicButton>
                </div>
              </div>
            )}
            {result?.outcome === "price_changed" && (
              <p role="alert">{t("priceChanged")}</p>
            )}
            {previous && (
              <div className="space-y-2" role="status">
                <p>{t("alreadyConfirmed", { code: previous.code })}</p>
                <PublicButton
                  href={`/account/bookings/${previous.id}`}
                  variant="outline"
                >
                  {t("seeBooking")}
                </PublicButton>
              </div>
            )}
            {selection && departure && !existingHold && (
              <form className="contact-form" onSubmit={submit} noValidate>
                <fieldset
                  className="contact-form-row @container min-w-0"
                  disabled={creation.isPending}
                >
                  <legend className="h4 mb-5">{t("contactDetails")}</legend>
                  {contactFields.map(
                    ({ name, type, autoComplete, maxLength }) => {
                      const id = `booking-${name}`;
                      const error = errors[name];

                      return (
                        <Field
                          key={name}
                          data-invalid={Boolean(error)}
                          className={
                            name === "name"
                              ? "col-span-full"
                              : "@max-[30rem]:col-span-full"
                          }
                        >
                          <FieldLabel htmlFor={id}>
                            {t(name)}
                            <span
                              aria-hidden="true"
                              className="text-destructive"
                            >
                              *
                            </span>
                          </FieldLabel>
                          <Input
                            id={id}
                            type={type}
                            autoComplete={autoComplete}
                            defaultValue={defaults[name]}
                            placeholder={
                              name === "email"
                                ? publicSite("emailPlaceholder")
                                : t(name)
                            }
                            maxLength={maxLength}
                            aria-invalid={Boolean(error)}
                            aria-describedby={error ? `${id}-error` : undefined}
                            className="scroll-mb-36"
                            required
                            {...form.register(name)}
                          />
                          {error && (
                            <FieldError id={`${id}-error`}>
                              {t(`${name}Invalid`)}
                            </FieldError>
                          )}
                        </Field>
                      );
                    },
                  )}
                  <Field className="col-span-full">
                    <FieldLabel htmlFor="booking-note">
                      {t("specialRequests")}
                    </FieldLabel>
                    <Textarea
                      id="booking-note"
                      className="scroll-mb-36"
                      rows={5}
                      placeholder={t("specialRequests")}
                      maxLength={5000}
                      {...form.register("note")}
                    />
                  </Field>
                </fieldset>
                <p className="text-sm text-muted-foreground">
                  {t("passengersLater")}
                </p>
                {canSubmit && total > BigInt(0) && (
                  <fieldset
                    className="flex flex-wrap gap-x-6 gap-y-3"
                    disabled={creation.isPending}
                  >
                    <legend className="h4 mb-4">{t("paymentChoice")}</legend>
                    {(["deposit", "full"] as const).map((choice) => (
                      <label
                        key={choice}
                        className="flex cursor-pointer items-center gap-2"
                      >
                        <input
                          type="radio"
                          className="size-4 accent-primary"
                          name="paymentChoice"
                          value={choice}
                          checked={paymentChoice === choice}
                          onChange={() => setPaymentChoice(choice)}
                        />
                        {t(choice)}
                      </label>
                    ))}
                  </fieldset>
                )}
                {canSubmit && (
                  <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
                    <strong className="md:hidden">
                      {format.number(total, vndFormatOptions)}
                    </strong>
                    <PublicButton type="submit" disabled={creation.isPending}>
                      {t(primaryAction)}
                    </PublicButton>
                  </div>
                )}
              </form>
            )}
          </div>
        )}
        {selection &&
          departure &&
          !existingHold &&
          (!finished || result.outcome !== "reopened") && (
            <Card className="min-w-0 md:sticky md:top-24">
              <CardHeader>
                <CardTitle className="text-lg">{tour.page.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2">
                  <dt>{departureText("departure")}</dt>
                  <dd>{formatDateOnly(departure.departureDate)}</dd>
                  {guestGroupLabel("adultCount")}
                  <dd>
                    {selection.adultCount} ×{" "}
                    {format.number(departure.priceVnd, vndFormatOptions)}
                  </dd>
                  {guestGroupLabel("childCount")}
                  <dd>
                    {selection.childCount}
                    {selection.childCount > 0 &&
                      departure.childPriceVnd !== undefined &&
                      ` × ${format.number(departure.childPriceVnd, vndFormatOptions)}`}
                  </dd>
                  {guestGroupLabel("infantCount")}
                  <dd>
                    {selection.infantCount}
                    {selection.infantCount > 0 &&
                      departure.infantPriceVnd !== undefined &&
                      ` × ${format.number(departure.infantPriceVnd, vndFormatOptions)}`}
                  </dd>
                  {!finished && departure.remainingSeats !== undefined && (
                    <>
                      <dt>{t("availability")}</dt>
                      <dd>
                        {departureText("availableSeats", {
                          count: departure.remainingSeats,
                        })}
                      </dd>
                    </>
                  )}
                </dl>
                {!finished && tour.guestAgeRules && (
                  <p className="text-sm text-muted-foreground">
                    {departureText("ageOnDeparture")}
                  </p>
                )}
                {displayTotal !== undefined && (
                  <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-3">
                    {finished ? t("bookingTotal") : departureText("estimate")}
                    <strong>
                      {format.number(displayTotal, vndFormatOptions)}
                    </strong>
                  </p>
                )}
              </CardContent>
            </Card>
          )}
      </div>
    </section>
  );
}
