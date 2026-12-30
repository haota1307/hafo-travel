"use client";

import {
  SheetDraft,
  DashboardEditFooter,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { useEffect, useState } from "react";
import type { BookingReader } from "../bookings.queries";
import { BookingCustomerPicker } from "./booking-customer-picker";
import { BookingBalanceNotice } from "./booking-balance-notice";
import { useFormatter, useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IntegerInput } from "@/components/shared/integer-input";
import { toast } from "@/components/ui/toast";
import { TimePicker } from "@/components/shared/time-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import {
  writeSchema,
  validPassengers,
  type Booking,
  type BookingDeparture,
  type ChangeBookingDepartureInput,
  type WriteBooking,
} from "../bookings.schema";

type FormDeparture = Pick<
  BookingDeparture,
  | "id"
  | "code"
  | "tourSlug"
  | "tourId"
  | "guestAgeRules"
  | "tourTitle"
  | "departureDate"
  | "priceVnd"
  | "childPriceVnd"
  | "infantPriceVnd"
> &
  Partial<Pick<BookingDeparture, "remainingSeats" | "capacity">>;

export function BookingForm({
  booking,
  canUpdate = true,
  canAdjustPrice = false,
  canChangeDeparture = false,
  departureError = false,
  reader,
  canReadCustomers = false,
  departures,
  canConfirm,
  initialValues,
  initialTourSlug,
  pending,
  blocked = false,
  holdRejected = false,
  onSave,
  onClose,
}: {
  booking?: Booking;
  canAdjustPrice?: boolean;
  canUpdate?: boolean;
  canChangeDeparture?: boolean;
  departureError?: boolean;
  reader?: BookingReader;
  canReadCustomers?: boolean;
  departures: FormDeparture[];
  canConfirm: boolean;
  initialValues?: Partial<WriteBooking>;
  initialTourSlug?: string;
  pending: boolean;
  blocked?: boolean;
  holdRejected?: boolean;
  onSave: (
    input: WriteBooking,
    reason?: string,
    replacement?: ChangeBookingDepartureInput,
  ) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.booking");
  const format = useFormatter();
  const [openedAt] = useState(() => Date.now());
  const [timestamp, setTimestamp] = useState(openedAt);
  const [tourSlug, setTourSlug] = useState(initialTourSlug ?? "");
  const [reason, setReason] = useState("");
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    trigger,
    formState: { isDirty, errors, isSubmitted },
  } = useForm<WriteBooking>({
    resolver: zodResolver(writeSchema),
    defaultValues: {
      name: "",
      email: "",
      phoneNumber: "",
      departureId: "",
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      holdExpiresAt: "",
      note: "",
      ...initialValues,
    },
  });
  const values = useWatch({ control });
  const contactMissing = errors.phoneNumber?.message === "contact";
  const departure = departures.find(({ id }) => id === values.departureId);
  const moving = booking && departure && booking.departureId !== departure.id;
  const passengerRules = booking &&
    departure && {
      departureDate: departure.departureDate,
      guestAgeRules:
        departure.tourId === booking.tourId
          ? booking.guestAgeRules
          : departure.guestAgeRules,
    };
  const ageInvalid =
    moving &&
    passengerRules &&
    !validPassengers(booking.passengers, {
      ...booking,
      ...passengerRules,
    });
  const detailsDisabled = pending || blocked || !canUpdate;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(openedAt);
  const sameDay = !booking && departure?.departureDate === today;
  const holdInvalid = Boolean(errors.holdExpiresAt) || holdRejected;
  const cutoff = departure
    ? new Date(`${departure.departureDate}T00:00:00+07:00`).getTime() - 60_000
    : undefined;
  const defaultHold =
    cutoff && !booking ? Math.min(openedAt + 86_400_000, cutoff) : undefined;
  const atHoldLimit =
    booking && cutoff && Date.parse(booking.holdExpiresAt) >= cutoff;
  const hold = atHoldLimit
    ? new Date(cutoff + 7 * 3_600_000).toISOString().slice(0, 19)
    : values.holdExpiresAt ||
      (defaultHold
        ? new Date(defaultHold + 7 * 3_600_000).toISOString().slice(0, 19)
        : "");
  const holdChanged =
    !booking || (!atHoldLimit && hold !== initialValues?.holdExpiresAt);
  const holdDisabled = detailsDisabled || !departure || Boolean(atHoldLimit);
  const counts = [
    { name: "adultCount", price: departure?.priceVnd },
    { name: "childCount", price: departure?.childPriceVnd },
    { name: "infantCount", price: departure?.infantPriceVnd },
  ] as const;
  const totalGuests = counts.reduce(
    (sum, { name }) => sum + (values[name] || 0),
    0,
  );
  const previousGuests = booking
    ? booking.adultCount + booking.childCount + booking.infantCount
    : 0;
  const replacement = booking?.departureOperationStatus === "cancelled";
  const [support, setSupport] = useState<number>();
  const discount = replacement && moving && canAdjustPrice ? (support ?? 0) : 0;
  const adjustment =
    -discount + (booking?.surchargeVnd ?? 0) - (booking?.discountVnd ?? 0);
  const totalAmount =
    departure &&
    !counts.some(({ name, price }) => values[name] && price == null)
      ? counts.reduce(
          (sum, { name, price }) => sum + (values[name] || 0) * (price ?? 0),
          adjustment,
        )
      : undefined;
  const freeBooking =
    !booking && Boolean(values.adultCount) && totalAmount === 0;
  const showHold =
    !sameDay && !freeBooking && (!booking || booking.status === "pending");
  const countsChanged =
    booking && counts.some(({ name }) => booking[name] !== values[name]);
  const movedTotal = moving
    ? booking.adultCount * departure.priceVnd +
      booking.childCount * (departure.childPriceVnd ?? 0) +
      booking.infantCount * (departure.infantPriceVnd ?? 0) +
      adjustment
    : booking?.totalVnd;
  const reasonRequired =
    (countsChanged || moving) &&
    booking &&
    booking.status === "confirmed" &&
    (discount > 0 ||
      totalGuests !== previousGuests ||
      totalAmount !== booking.totalVnd ||
      movedTotal !== booking.totalVnd);
  const outputClassName =
    "flex min-h-9 items-center rounded-lg border border-input/50 bg-transparent px-2.5 text-sm tabular-nums dark:bg-input/30";

  useEffect(() => {
    const timer = setInterval(() => setTimestamp(Date.now()), 1000);

    return () => clearInterval(timer);
  }, []);

  function submit(input: WriteBooking) {
    const seats = input.adultCount + input.childCount + input.infantCount;

    if (!departure || (sameDay && !canConfirm)) {
      setError("departureId", { message: t("departureUnavailable") });

      return;
    }
    if (
      departure.remainingSeats != null &&
      (moving
        ? Math.max(seats, previousGuests) > departure.remainingSeats
        : seats > departure.remainingSeats + previousGuests)
    ) {
      toast.add({ type: "error", title: t("capacityExceeded") });

      return;
    }
    if (
      ((input.childCount > 0 || (moving && booking.childCount > 0)) &&
        departure.childPriceVnd == null) ||
      ((input.infantCount > 0 || (moving && booking.infantCount > 0)) &&
        departure.infantPriceVnd == null)
    ) {
      toast.add({ type: "error", title: t("priceUnavailable") });

      return;
    }

    if (
      totalAmount == null ||
      totalAmount < 0 ||
      !Number.isSafeInteger(totalAmount)
    ) {
      toast.add({ type: "error", title: t("adjustmentInvalid") });

      return;
    }
    if (ageInvalid) {
      return;
    }
    if (
      booking &&
      countsChanged &&
      !validPassengers(booking.passengers, {
        ...booking,
        ...input,
        ...passengerRules,
      })
    ) {
      toast.add({ type: "error", title: t("countsPassengersInvalid") });

      return;
    }
    if (reasonRequired && !reason.trim()) {
      toast.add({ type: "error", title: t("countsReasonRequired") });

      return;
    }

    const holdTimestamp = Date.parse(`${hold}+07:00`);

    if (
      showHold &&
      holdChanged &&
      (!Number.isFinite(holdTimestamp) ||
        holdTimestamp <= timestamp ||
        !cutoff ||
        holdTimestamp > cutoff ||
        (booking && holdTimestamp <= Date.parse(booking.holdExpiresAt)))
    ) {
      setError("holdExpiresAt", { message: t("holdInvalid") });

      return;
    }

    onSave(
      {
        ...input,
        holdExpiresAt:
          showHold && input.holdExpiresAt && holdChanged
            ? new Date(holdTimestamp).toISOString()
            : undefined,
      },
      reason.trim(),
      replacement && moving
        ? {
            departureId: departure.id,
            sourceDepartureId: booking.departureId,
            expectedDepartureDate: departure.departureDate,
            expectedTotalVnd: totalAmount,
            supportDiscountVnd: discount || undefined,
          }
        : undefined,
    );
  }

  return (
    <form
      className="flex grow shrink-0 flex-col gap-6"
      noValidate
      onSubmit={handleSubmit(submit)}
    >
      <SheetDraft
        dirty={
          isDirty || tourSlug !== (initialTourSlug ?? "") || Boolean(reason)
        }
      />
      <fieldset
        className="grid min-w-0 gap-4"
        disabled={pending || blocked}
        aria-label={t("trip")}
      >
        {initialTourSlug && (
          <FormCombobox
            name="tour"
            label={t("tour")}
            disabled={pending || blocked}
            options={[
              ...new Map(
                departures.map((item) => [
                  item.tourSlug,
                  { value: item.tourSlug, label: item.tourTitle },
                ]),
              ).values(),
            ]}
            selection={{
              value: tourSlug,
              invalid: false,
              onBlur: () => undefined,
              onChange: (value) => {
                setTourSlug(value);
                setValue("departureId", "");
              },
            }}
          />
        )}
        <Controller
          name="departureId"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || ageInvalid}>
              <FormCombobox
                name={field.name}
                label={t("trip")}
                placeholder=""
                required
                disabled={
                  Boolean(booking && !canChangeDeparture) || pending || blocked
                }
                options={departures
                  .filter((item) =>
                    booking
                      ? item.id === booking.departureId ||
                        item.departureDate > today ||
                        (booking.status === "confirmed" &&
                          item.departureDate === today)
                      : canConfirm || item.departureDate !== today,
                  )
                  .filter((item) => !tourSlug || item.tourSlug === tourSlug)
                  .map((item) => ({
                    value: item.id,
                    label:
                      `${item.code} · ${item.tourTitle} · ${formatDateOnly(item.departureDate)}` +
                      (item.remainingSeats != null && item.capacity != null
                        ? ` · ${t("remaining")}: ${format.number(item.remainingSeats)} / ${format.number(item.capacity)}`
                        : ""),
                  }))}
                selection={{
                  value: field.value,
                  onChange: field.onChange,
                  onBlur: field.onBlur,
                  invalid: fieldState.invalid || Boolean(ageInvalid),
                  describedBy:
                    fieldState.invalid || ageInvalid
                      ? "booking-departure-error"
                      : undefined,
                }}
              />
              {departureError && (
                <FieldError>{t("departureChangeUnavailable")}</FieldError>
              )}
              {(fieldState.invalid || ageInvalid) && (
                <FieldError id="booking-departure-error">
                  {t(
                    ageInvalid ? "departureAgeInvalid" : "departureUnavailable",
                  )}
                </FieldError>
              )}
            </Field>
          )}
        />
      </fieldset>
      <fieldset
        className="grid min-w-0 gap-4"
        disabled={detailsDisabled}
        aria-label={t("contactSection")}
      >
        {reader && canReadCustomers && (
          <BookingCustomerPicker
            reader={reader}
            onSelect={(customer) => {
              setValue("customerUserId", customer?.userId, {
                shouldDirty: true,
              });

              if (customer) {
                setValue("name", customer.name, { shouldDirty: true });
                setValue("email", customer.email, { shouldDirty: true });
                setValue("phoneNumber", customer.phoneNumber ?? "", {
                  shouldDirty: true,
                });

                if (isSubmitted) {
                  void trigger(["name", "email", "phoneNumber"]);
                }
              }
            }}
          />
        )}
        <div className="grid grid-cols-2 gap-4">
          {(["name", "email", "phoneNumber"] as const).map((name) => {
            const sharedError = name !== "name" && contactMissing;
            const invalid = sharedError || Boolean(errors[name]);

            return (
              <Field
                key={name}
                className={name === "name" ? "col-span-2" : "min-w-0"}
                data-invalid={invalid}
              >
                <FieldLabel htmlFor={`booking-${name}`}>
                  {t(name)}
                  {name === "name" && (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  )}
                </FieldLabel>
                <Input
                  {...register(
                    name,
                    name === "email" ? { deps: "phoneNumber" } : undefined,
                  )}
                  id={`booking-${name}`}
                  defaultValue={initialValues?.[name]}
                  maxLength={
                    name === "name"
                      ? 200
                      : name === "phoneNumber"
                        ? 40
                        : undefined
                  }
                  type={
                    name === "email"
                      ? "email"
                      : name === "phoneNumber"
                        ? "tel"
                        : "text"
                  }
                  required={name === "name"}
                  aria-invalid={invalid}
                  aria-describedby={
                    sharedError
                      ? "booking-contact-error"
                      : errors[name]
                        ? `booking-${name}-error`
                        : undefined
                  }
                />
                {!sharedError && errors[name] && (
                  <FieldError id={`booking-${name}-error`}>
                    {t(
                      name === "phoneNumber"
                        ? "contactRequired"
                        : name === "email"
                          ? "emailInvalid"
                          : "nameRequired",
                    )}
                  </FieldError>
                )}
              </Field>
            );
          })}
          {contactMissing && (
            <FieldError id="booking-contact-error" className="col-span-2">
              {t("contactRequired")}
            </FieldError>
          )}
        </div>
      </fieldset>
      <fieldset
        className="grid min-w-0 gap-4"
        disabled={detailsDisabled}
        aria-label={t("guests")}
      >
        {counts.map(({ name, price }) => (
          <div key={name} className="grid grid-cols-2 gap-4">
            <Controller
              name={name}
              control={control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={`booking-${name}`}>
                    {t(name)}
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FieldLabel>
                  <IntegerInput
                    {...field}
                    id={`booking-${name}`}
                    required
                    disabled={pending || blocked}
                    onValueChange={(value) =>
                      field.onChange(value ?? Number.NaN)
                    }
                    aria-invalid={fieldState.invalid}
                    aria-describedby={
                      fieldState.invalid ? `booking-${name}-error` : undefined
                    }
                  />
                  {fieldState.invalid && (
                    <FieldError id={`booking-${name}-error`}>
                      {t(
                        name === "adultCount"
                          ? "adultRequired"
                          : "countInvalid",
                      )}
                    </FieldError>
                  )}
                </Field>
              )}
            />
            <Field>
              <FieldLabel htmlFor={`booking-${name}-total`}>
                {t("lineTotal")}
              </FieldLabel>
              <output
                id={`booking-${name}-total`}
                htmlFor={`booking-${name}`}
                className={outputClassName}
              >
                {price != null && Number.isFinite(values[name])
                  ? format.number((values[name] ?? 0) * price)
                  : null}
              </output>
            </Field>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-4 font-semibold">
          <Field>
            <FieldLabel htmlFor="booking-total-guests">
              {t("totalGuests")}
            </FieldLabel>
            <output id="booking-total-guests" className={outputClassName}>
              {format.number(totalGuests)}
            </output>
          </Field>
          <Field>
            <FieldLabel htmlFor="booking-total-amount">
              {t("lineTotal")}
            </FieldLabel>
            <output id="booking-total-amount" className={outputClassName}>
              {totalAmount == null ? null : format.number(totalAmount)}
            </output>
          </Field>
        </div>
      </fieldset>
      {replacement && moving && canAdjustPrice && (
        <Field>
          <FieldLabel htmlFor="support-discount">
            {t("supportDiscount")}
          </FieldLabel>
          <IntegerInput
            id="support-discount"
            disabled={pending || blocked}
            value={support}
            onValueChange={setSupport}
          />
        </Field>
      )}
      {moving &&
        totalAmount != null &&
        (!replacement || booking.retainedVnd != null) && (
          <div className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
            <span>
              {t(replacement ? "replacementRetained" : "departureOldTotal")}
            </span>
            <span>
              {format.number(
                replacement ? (booking.retainedVnd ?? 0) : booking.totalVnd,
                vndFormatOptions,
              )}
            </span>
            <span>{t("departureDifference")}</span>
            <span>
              {format.number(
                totalAmount -
                  (replacement ? (booking.retainedVnd ?? 0) : booking.totalVnd),
                vndFormatOptions,
              )}
            </span>
          </div>
        )}
      {booking && (countsChanged || moving) && totalAmount != null && (
        <BookingBalanceNotice booking={booking} newTotal={totalAmount} />
      )}
      {(countsChanged || moving) && (
        <Field>
          <FieldLabel htmlFor="booking-counts-reason">
            {t(moving ? "departureReason" : "countsReason")}
            {reasonRequired && (
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            )}
          </FieldLabel>
          <Textarea
            id="booking-counts-reason"
            required={reasonRequired}
            disabled={pending || blocked}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={5000}
          />
        </Field>
      )}
      {sameDay || freeBooking ? (
        <p className="text-sm text-muted-foreground">
          {t(freeBooking ? "freeConfirmation" : "sameDayConfirmation")}
        </p>
      ) : (
        showHold && (
          <Controller
            name="holdExpiresAt"
            control={control}
            render={({ field }) => (
              <Field data-invalid={holdInvalid}>
                <div className="grid grid-cols-2 gap-4">
                  <Field className="min-w-0">
                    <FieldLabel htmlFor="booking-hold-date">
                      {t("hold")}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FieldLabel>
                    <FormDatePicker
                      id="booking-hold-date"
                      label={t("hold")}
                      value={hold.slice(0, 10)}
                      onChange={(date) =>
                        field.onChange(
                          date ? `${date}T${hold.slice(11) || "23:59:00"}` : "",
                        )
                      }
                      onBlur={field.onBlur}
                      ref={field.ref}
                      disabled={holdDisabled}
                      invalid={holdInvalid}
                      max={
                        cutoff
                          ? new Date(
                              `${new Date(cutoff + 7 * 3_600_000).toISOString().slice(0, 10)}T00:00:00`,
                            )
                          : undefined
                      }
                    />
                  </Field>
                  <Field className="min-w-0">
                    <FieldLabel htmlFor="booking-hold-time">
                      {t("time")}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FieldLabel>
                    <TimePicker
                      id="booking-hold-time"
                      required
                      aria-label={t("holdTime")}
                      value={hold.slice(11)}
                      onChange={(event) =>
                        field.onChange(
                          `${hold.slice(0, 10)}T${event.target.value}`,
                        )
                      }
                      onBlur={field.onBlur}
                      disabled={holdDisabled}
                      aria-invalid={holdInvalid}
                      aria-describedby={
                        holdInvalid ? "booking-hold-date-error" : undefined
                      }
                    />
                  </Field>
                </div>
                {holdInvalid && (
                  <FieldError id="booking-hold-date-error">
                    {t(booking ? "extendHoldError" : "holdInvalid")}
                  </FieldError>
                )}
              </Field>
            )}
          />
        )
      )}
      <Field>
        <FieldLabel htmlFor="booking-note">{t("note")}</FieldLabel>
        <Textarea
          {...register("note")}
          id="booking-note"
          defaultValue={initialValues?.note}
          maxLength={5000}
          disabled={detailsDisabled}
        />
      </Field>
      {booking ? (
        <DashboardEditFooter
          onCancel={onClose}
          pending={pending || blocked}
          disabled={!departures.length || (replacement && !moving)}
        />
      ) : (
        <DashboardSheetFooter onClose={onClose} pending={pending || blocked}>
          <Button
            type="submit"
            disabled={pending || blocked || !departures.length}
          >
            {pending ? t("saving") : t("save")}
          </Button>
        </DashboardSheetFooter>
      )}
    </form>
  );
}
