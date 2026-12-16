"use client";

import { memo } from "react";
import { Trash2 } from "lucide-react";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useTranslations } from "next-intl";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import {
  passengerAgeGroup,
  passengerGroups,
  type Booking,
  type BookingPassenger,
} from "../bookings.schema";

export const BookingPassengerFields = memo(function BookingPassengerFields({
  index,
  passenger,
  booking,
  adult,
  child,
  infant,
  onRemove,
  disabled,
  invalid,
  onChange,
}: {
  index: number;
  passenger: BookingPassenger;
  booking: Booking;
  adult: number;
  child: number;
  infant: number;
  onRemove: (index: number) => void;
  disabled: boolean;
  invalid: boolean;
  onChange: (index: number, value: BookingPassenger) => void;
}) {
  const t = useTranslations("dashboard.booking");

  const { container } = useDashboardLayout();
  const remaining = { adult, child, infant };
  const title = t("passengerNumber", { number: index + 1 });

  function update(changes: Partial<BookingPassenger>) {
    onChange(index, { ...passenger, ...changes });

    if (
      changes.ageGroup &&
      changes.ageGroup !== passenger.ageGroup &&
      remaining[changes.ageGroup] <= 0
    ) {
      toast.add({
        type: "error",
        title: t("passengerLimit", { group: t(changes.ageGroup) }),
      });
    }
  }

  return (
    <TableRow>
      <TableCell className="text-center tabular-nums">{index + 1}</TableCell>
      <TableCell>
        <Input
          disabled={disabled}
          aria-label={title + " · " + t("passengerName")}
          id={`passenger-${index}-name`}
          aria-invalid={invalid}
          value={passenger.name}
          required
          maxLength={200}
          onChange={(event) => update({ name: event.target.value })}
        />
        {invalid && <FieldError>{t("passengerRequired")}</FieldError>}
      </TableCell>
      <TableCell>
        <label className="sr-only" htmlFor={`passenger-${index}-birth`}>
          {title} · {t("dateOfBirth")}
        </label>
        <FormDatePicker
          id={`passenger-${index}-birth`}
          label={t("dateOfBirth")}
          value={passenger.dateOfBirth}
          onChange={(dateOfBirth) =>
            update({
              dateOfBirth,
              ageGroup: dateOfBirth
                ? passengerAgeGroup(dateOfBirth, booking)
                : passenger.ageGroup,
            })
          }
          onBlur={() => {}}
          ref={null}
          disabled={disabled}
          invalid={false}
          max={new Date(`${booking.departureDate}T00:00:00`)}
        />
      </TableCell>
      <TableCell className="[&_label]:sr-only">
        <FormCombobox
          name={`passenger-${index}-group`}
          label={t("ageGroup")}
          searchable={false}
          required
          disabled={disabled || Boolean(passenger.dateOfBirth)}
          options={passengerGroups.map((group) => ({
            value: group,
            label: t(group),
            disabled: group !== passenger.ageGroup && remaining[group] <= 0,
          }))}
          selection={{
            value: passenger.ageGroup,
            invalid: remaining[passenger.ageGroup] < 0,
            onBlur: () => {},
            onChange: (ageGroup) =>
              update({
                ageGroup: ageGroup as BookingPassenger["ageGroup"],
              }),
          }}
        />
      </TableCell>
      <TableCell className="[&_label]:sr-only">
        <FormCombobox
          name={`passenger-${index}-gender`}
          label={t("gender")}
          searchable={false}
          disabled={disabled}
          options={(["male", "female", "other"] as const).map((gender) => ({
            value: gender,
            label: t(gender),
          }))}
          selection={{
            value: passenger.gender || "other",
            invalid: false,
            onBlur: () => {},
            onChange: (gender) =>
              update({
                gender: gender as BookingPassenger["gender"],
              }),
          }}
        />
      </TableCell>
      <TableCell>
        <Input
          disabled={disabled}
          aria-label={title + " · " + t("phoneNumber")}
          id={`passenger-${index}-phone`}
          type="tel"
          value={passenger.phoneNumber ?? ""}
          maxLength={40}
          onChange={(event) => update({ phoneNumber: event.target.value })}
        />
      </TableCell>
      <TableCell>
        <Input
          id={`passenger-${index}-note`}
          aria-label={title + " · " + t("passengerNote")}
          value={passenger.note ?? ""}
          maxLength={5000}
          disabled={disabled}
          onChange={(event) => update({ note: event.target.value })}
        />
      </TableCell>
      <TableCell className="text-center">
        <LabeledTooltip
          label={t("removePassenger")}
          portalContainer={container}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={t("removePassenger") + " · " + title}
            disabled={disabled}
            onClick={() => onRemove(index)}
          >
            <Trash2 />
          </Button>
        </LabeledTooltip>
      </TableCell>
    </TableRow>
  );
});
