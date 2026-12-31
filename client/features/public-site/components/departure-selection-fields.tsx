"use client";

import { useId, useRef } from "react";
import { CircleQuestionMark, Minus, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { IntegerInput } from "@/components/shared/integer-input";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  getDepartureTotal,
  getGuestCounts,
  GUEST_COUNT_LIMIT,
  GuestCountsSchema,
  MIN_ADULT_COUNT,
  type GuestCounts,
} from "@/features/departures/departure-selection";
import type { TourDeparture } from "@/features/departures/departures.schema";
import type { GuestAgeRules } from "@/features/tours/tours.schema";
import { formatDateOnly } from "@/lib/format-date-time";
import { vndFormatOptions } from "@/lib/utils";
import { usePublicPortalContainer } from "./public-experience";

export function DepartureSelectionFields({
  departures,
  departure,
  guestAgeRules,
  counts,
  onDepartureChange,
  onCountsChange,
  disabled,
  showAvailability,
  quoteTotal,
}: {
  departures: TourDeparture[];
  departure?: TourDeparture;
  guestAgeRules?: GuestAgeRules;
  counts: Partial<GuestCounts>;
  onDepartureChange: (id: string) => void;
  onCountsChange: (counts: Partial<GuestCounts>) => void;
  disabled?: boolean;
  showAvailability?: boolean;
  quoteTotal?: number | null;
}) {
  const t = useTranslations("publicSite.departureQuote");
  const format = useFormatter();
  const id = useId();
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const portalContainer = usePublicPortalContainer() ?? fieldsetRef;
  const guestCounts = getGuestCounts(counts);
  const validated = GuestCountsSchema.safeParse(guestCounts);
  const total =
    quoteTotal !== undefined
      ? quoteTotal
      : departure && validated.success
        ? getDepartureTotal(departure, validated.data)
        : undefined;
  const groups = [
    { name: "adultCount", price: departure?.priceVnd },
    { name: "childCount", price: departure?.childPriceVnd },
    { name: "infantCount", price: departure?.infantPriceVnd },
  ] as const;
  const departuresByDate = new Map<string, TourDeparture[]>();

  for (const trip of departures) {
    const tripsOnDate = departuresByDate.get(trip.departureDate);

    if (tripsOnDate) {
      tripsOnDate.push(trip);
    } else {
      departuresByDate.set(trip.departureDate, [trip]);
    }
  }

  const departureOptions = Array.from(departuresByDate).flatMap(
    ([departureDate, trips]) => {
      const date = formatDateOnly(departureDate);

      return trips.map(({ id, priceVnd, remainingSeats }, index) => ({
        value: id,
        priceVnd,
        remainingSeats,
        label:
          trips.length > 1
            ? t("sameDateOption", { date, number: index + 1 })
            : date,
      }));
    },
  );

  return (
    <fieldset
      ref={fieldsetRef}
      className="grid min-w-0 gap-3"
      disabled={disabled}
    >
      <RadioGroup
        aria-label={t("departure")}
        className="grid-cols-3"
        value={departure?.id ?? ""}
        onValueChange={onDepartureChange}
        disabled={disabled}
      >
        {departureOptions.map(({ value, label, priceVnd, remainingSeats }) => (
          <label
            key={value}
            htmlFor={`${id}-${value}`}
            className="relative grid min-w-0 cursor-pointer content-start gap-1 rounded-lg border border-input p-2 transition-colors hover:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-data-checked:border-primary has-data-checked:bg-accent has-data-disabled:cursor-default sm:p-2.5"
          >
            <span className="text-xs font-semibold wrap-break-word tabular-nums sm:text-sm">
              {label}
            </span>
            {showAvailability && remainingSeats !== undefined && (
              <span className="text-xs wrap-break-word text-muted-foreground tabular-nums">
                {t("availableSeats", { count: remainingSeats })}
              </span>
            )}
            <span className="text-xs wrap-break-word text-muted-foreground tabular-nums sm:text-sm">
              <span className="sr-only">{t("adultCount")} </span>
              {priceVnd === 0
                ? t("free")
                : format
                    .number(priceVnd, vndFormatOptions)
                    .replace(/\u00a0|\u202f/g, " ")}
            </span>
            <RadioGroupItem
              id={`${id}-${value}`}
              value={value}
              className="sr-only"
            />
          </label>
        ))}
      </RadioGroup>
      {guestAgeRules && (
        <p className="text-sm text-muted-foreground">{t("ageOnDeparture")}</p>
      )}
      {groups.map(({ name, price }) => {
        const value = guestCounts[name];
        const minimum = name === "adultCount" ? MIN_ADULT_COUNT : 0;
        const label = t(name);
        const invalid =
          !validated.success &&
          validated.error.issues.some(({ path }) => path[0] === name);

        return (
          <Field
            className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-x-3 gap-y-1"
            key={name}
            data-invalid={invalid}
          >
            <div className="grid gap-1">
              <div className="flex items-center gap-1">
                <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
                {guestAgeRules && (
                  <LabeledTooltip
                    label={t(`${name}Age`, guestAgeRules)}
                    portalContainer={portalContainer}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="text-muted-foreground"
                      aria-label={t("ageHelp", { name: label })}
                    >
                      <CircleQuestionMark
                        aria-hidden="true"
                        className="size-3.5"
                      />
                    </Button>
                  </LabeledTooltip>
                )}
              </div>
              {departure && (
                <span className="text-sm text-muted-foreground">
                  {price === undefined
                    ? t("onRequest")
                    : price === 0
                      ? t("free")
                      : format.number(price, vndFormatOptions)}
                </span>
              )}
            </div>
            <ButtonGroup className="w-full" aria-label={label}>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("decrease", { name: label })}
                disabled={disabled || value <= minimum}
                onClick={() =>
                  onCountsChange({
                    ...counts,
                    [name]: Math.min(value - 1, GUEST_COUNT_LIMIT),
                  })
                }
              >
                <Minus aria-hidden="true" />
              </Button>
              <IntegerInput
                id={`${id}-${name}`}
                className="px-1 text-center tabular-nums"
                value={counts[name]}
                aria-invalid={invalid}
                aria-describedby={
                  !validated.success ? `${id}-count-error` : undefined
                }
                onValueChange={(value) =>
                  onCountsChange({ ...counts, [name]: value })
                }
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("increase", { name: label })}
                disabled={disabled || value >= GUEST_COUNT_LIMIT}
                onClick={() => onCountsChange({ ...counts, [name]: value + 1 })}
              >
                <Plus aria-hidden="true" />
              </Button>
            </ButtonGroup>
          </Field>
        );
      })}
      {!validated.success && (
        <p
          id={`${id}-count-error`}
          className="text-sm text-destructive"
          role="status"
        >
          {t(
            guestCounts.adultCount < MIN_ADULT_COUNT
              ? "adultRequired"
              : "invalidCount",
          )}
        </p>
      )}
      {departure && validated.success && total !== null && (
        <div
          className="flex flex-wrap justify-between gap-x-3 gap-y-1 font-medium"
          aria-live="polite"
        >
          <span>{t("estimate")}</span>
          <strong>
            {total === undefined
              ? t("onRequest")
              : format.number(total, vndFormatOptions)}
          </strong>
        </div>
      )}
    </fieldset>
  );
}
