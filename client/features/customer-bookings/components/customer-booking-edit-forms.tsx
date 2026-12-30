"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { parseISO } from "date-fns";
import { useId, type ReactNode } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import { Textarea } from "@/components/ui/textarea";
import { passengerGroups } from "@/features/bookings/bookings.schema";
import { PublicButton } from "@/features/public-site/components/public-button";
import { HttpError } from "@/lib/http";
import { useUpdateCustomerBooking } from "../customer-bookings.queries";
import {
  CustomerBookingContactSchema,
  CustomerBookingPassengersSchema,
  type CustomerBookingDetail,
} from "../customer-bookings.schema";

type BookingEditFormProps = {
  booking: CustomerBookingDetail;
  userId: string;
  close: () => void;
};

function SaveBookingDetails({
  children,
  pending,
  error,
  close,
}: {
  children?: ReactNode;
  pending: boolean;
  error: string | undefined;
  close: () => void;
}) {
  const t = useTranslations("customerBookings.detail.edit");

  return (
    <>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <div
          className={
            children === undefined
              ? "flex flex-wrap gap-2"
              : "ms-auto flex flex-wrap justify-end gap-2"
          }
        >
          <PublicButton type="submit" withArrow={false} disabled={pending}>
            {t(pending ? "saving" : "save")}
          </PublicButton>
          <PublicButton
            type="button"
            variant="outline"
            withArrow={false}
            disabled={pending}
            onClick={close}
          >
            {t("cancel")}
          </PublicButton>
        </div>
      </div>
    </>
  );
}

export function BookingContactForm({
  booking,
  userId,
  close,
}: BookingEditFormProps) {
  const t = useTranslations("customerBookings.detail.edit");
  const update = useUpdateCustomerBooking(userId, booking.id);
  const form = useForm({
    defaultValues: {
      name: booking.name,
      email: booking.email ?? "",
      phoneNumber: booking.phoneNumber ?? "",
    },
    resolver: zodResolver(CustomerBookingContactSchema),
  });
  const { errors, isDirty } = form.formState;
  const { leave, dialog } = useDiscardChanges(isDirty);

  function cancel() {
    leave(close);
  }

  const fields = [
    { name: "name", type: "text", autoComplete: "name", maxLength: 200 },
    { name: "email", type: "email", autoComplete: "email", maxLength: 254 },
    { name: "phoneNumber", type: "tel", autoComplete: "tel", maxLength: 40 },
  ] as const;

  return (
    <form
      className="grid gap-3"
      onSubmit={form.handleSubmit((input) =>
        update.mutate({ section: "contact", input }, { onSuccess: close }),
      )}
    >
      {dialog}
      {fields.map(({ name, ...attributes }) => (
        <label key={name} className="grid gap-1">
          {t(name)} *
          <Input
            {...attributes}
            {...form.register(name)}
            required
            aria-invalid={!!errors[name]}
            disabled={update.isPending}
          />
        </label>
      ))}
      <SaveBookingDetails
        pending={update.isPending}
        error={
          Object.keys(errors).length > 0
            ? t("invalidContact")
            : update.isError
              ? t("saveError")
              : undefined
        }
        close={cancel}
      />
    </form>
  );
}

export function BookingPassengersForm({
  booking,
  userId,
  close,
}: BookingEditFormProps) {
  const t = useTranslations("customerBookings.detail");
  const update = useUpdateCustomerBooking(userId, booking.id);
  const form = useForm({
    defaultValues: { passengers: booking.passengers },
    resolver: zodResolver(CustomerBookingPassengersSchema),
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "passengers",
  });
  const formId = useId();
  const empty = !fields.length && !booking.passengers.length;
  const passengers = useWatch({ control: form.control, name: "passengers" });
  const remaining = {
    adult: booking.adultCount,
    child: booking.childCount,
    infant: booking.infantCount,
  };

  for (const passenger of passengers) {
    remaining[passenger.ageGroup] -= 1;
  }

  const nextGroup = passengerGroups.find((group) => remaining[group] > 0);
  const { errors, isDirty } = form.formState;
  const { leave, dialog } = useDiscardChanges(isDirty);

  function cancel() {
    leave(close);
  }

  const invalidPassengers =
    !!errors.passengers ||
    (update.error instanceof HttpError && update.error.status === 400);

  function removeButton(index: number) {
    return (
      <PublicButton
        type="button"
        variant="destructive"
        withArrow={false}
        className="w-fit"
        disabled={update.isPending}
        aria-label={t("edit.removePassenger", { index: index + 1 })}
        onClick={() => remove(index)}
      >
        {t("edit.remove")}
      </PublicButton>
    );
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={form.handleSubmit(({ passengers }) =>
        update.mutate(
          {
            section: "passengers",
            input: {
              passengers: passengers.map(
                ({ dateOfBirth, gender, phoneNumber, note, ...passenger }) => ({
                  ...passenger,
                  dateOfBirth: dateOfBirth || undefined,
                  gender: gender || undefined,
                  phoneNumber: phoneNumber || undefined,
                  note: note || undefined,
                }),
              ),
            },
          },
          { onSuccess: close },
        ),
      )}
    >
      <p className="text-muted-foreground" aria-live="polite">
        {t("passengerProgress", {
          count: fields.length,
          total: booking.adultCount + booking.childCount + booking.infantCount,
        })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <PublicButton
          type="button"
          variant="outline"
          withArrow={false}
          disabled={update.isPending || remaining.adult <= 0}
          onClick={() =>
            append({
              name: booking.name,
              phoneNumber: booking.phoneNumber,
              ageGroup: "adult",
            })
          }
        >
          {t("edit.copyBooker")}
        </PublicButton>
        <PublicButton
          type="button"
          variant={empty ? "default" : "outline"}
          withArrow={false}
          disabled={update.isPending || !nextGroup}
          onClick={() => {
            if (nextGroup) {
              append({ name: "", ageGroup: nextGroup });
            }
          }}
        >
          {t("edit.addPassenger")}
        </PublicButton>
        {empty && (
          <PublicButton
            type="button"
            variant="ghost"
            withArrow={false}
            className="ms-auto"
            onClick={cancel}
          >
            {t("edit.cancel")}
          </PublicButton>
        )}
      </div>
      {dialog}
      {fields.map(({ id }, index) => (
        <fieldset
          key={id}
          className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"
          disabled={update.isPending}
        >
          <legend className="px-1 font-semibold">
            {t("edit.passenger", { index: index + 1 })}
          </legend>
          <label className="grid gap-1.5">
            <span className="text-sm font-medium">
              {t("edit.name")}{" "}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </span>
            <Input
              {...form.register(`passengers.${index}.name`)}
              maxLength={200}
              required
              aria-invalid={!!errors.passengers?.[index]?.name}
            />
          </label>

          <Controller
            control={form.control}
            name={`passengers.${index}.ageGroup`}
            render={({ field, fieldState }) => (
              <FormCombobox
                name={field.name}
                label={t("edit.ageGroup")}
                required
                disabled={update.isPending}
                searchable={false}
                options={passengerGroups.map((group) => ({
                  value: group,
                  label: t(`ageGroup.${group}`),
                  disabled: field.value !== group && remaining[group] <= 0,
                }))}
                selection={{
                  value: field.value,
                  onChange: field.onChange,
                  onBlur: field.onBlur,
                  invalid: fieldState.invalid,
                }}
              />
            )}
          />
          <Controller
            control={form.control}
            name={`passengers.${index}.dateOfBirth`}
            render={({ field, fieldState }) => (
              <div className="grid min-w-0 gap-1.5">
                <label className="text-sm font-medium" htmlFor={formId + id}>
                  {t("edit.dateOfBirth")}
                </label>
                <FormDatePicker
                  id={formId + id}
                  label={t("edit.dateOfBirth")}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  disabled={update.isPending}
                  invalid={fieldState.invalid}
                  max={parseISO(booking.departureDate)}
                />
              </div>
            )}
          />
          <Controller
            control={form.control}
            name={`passengers.${index}.gender`}
            render={({ field, fieldState }) => (
              <FormCombobox
                name={field.name}
                label={t("edit.gender")}
                disabled={update.isPending}
                searchable={false}
                options={[
                  { value: "", label: t("edit.unspecifiedGender") },
                  ...(["male", "female", "other"] as const).map((gender) => ({
                    value: gender,
                    label: t(`gender.${gender}`),
                  })),
                ]}
                selection={{
                  value: field.value ?? "",
                  onChange: field.onChange,
                  onBlur: field.onBlur,
                  invalid: fieldState.invalid,
                }}
              />
            )}
          />
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            {t("edit.phoneNumber")}
            <Input
              type="tel"
              maxLength={40}
              {...form.register(`passengers.${index}.phoneNumber`)}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            {t("edit.note")}
            <Textarea
              maxLength={5000}
              {...form.register(`passengers.${index}.note`)}
            />
          </label>
          {index < fields.length - 1 && removeButton(index)}
        </fieldset>
      ))}
      {!empty && (
        <SaveBookingDetails
          pending={update.isPending}
          error={
            invalidPassengers
              ? t("edit.invalidPassengers")
              : update.isError
                ? t("edit.saveError")
                : undefined
          }
          close={cancel}
        >
          {fields.length > 0 && removeButton(fields.length - 1)}
        </SaveBookingDetails>
      )}
    </form>
  );
}
