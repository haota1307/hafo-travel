"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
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
  pending,
  error,
  close,
}: {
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
      <div className="flex flex-wrap gap-2">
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
  const { errors } = form.formState;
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
        close={close}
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
  const { errors } = form.formState;
  const invalidPassengers =
    !!errors.passengers ||
    (update.error instanceof HttpError && update.error.status === 400);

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
      <div className="flex flex-wrap gap-2">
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
          variant="outline"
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
      </div>
      {fields.map(({ id }, index) => (
        <fieldset
          key={id}
          className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"
          disabled={update.isPending}
        >
          <legend className="px-1 font-semibold">
            {t("edit.passenger", { index: index + 1 })}
          </legend>
          <label className="grid gap-1">
            {t("edit.name")} *
            <Input
              {...form.register(`passengers.${index}.name`)}
              maxLength={200}
              required
              aria-invalid={!!errors.passengers?.[index]?.name}
            />
          </label>
          <label className="grid gap-1">
            {t("edit.ageGroup")} *
            <NativeSelect
              className="w-full"
              {...form.register(`passengers.${index}.ageGroup`)}
              required
            >
              {passengerGroups.map((group) => (
                <NativeSelectOption
                  key={group}
                  value={group}
                  disabled={
                    passengers[index]?.ageGroup !== group &&
                    remaining[group] <= 0
                  }
                >
                  {t(`ageGroup.${group}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1">
            {t("edit.dateOfBirth")}
            <Input
              type="date"
              max={booking.departureDate}
              {...form.register(`passengers.${index}.dateOfBirth`)}
            />
          </label>
          <label className="grid gap-1">
            {t("edit.gender")}
            <NativeSelect
              className="w-full"
              {...form.register(`passengers.${index}.gender`)}
            >
              <NativeSelectOption value="">
                {t("edit.unspecifiedGender")}
              </NativeSelectOption>
              {(["male", "female", "other"] as const).map((gender) => (
                <NativeSelectOption key={gender} value={gender}>
                  {t(`gender.${gender}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1">
            {t("edit.phoneNumber")}
            <Input
              type="tel"
              maxLength={40}
              {...form.register(`passengers.${index}.phoneNumber`)}
            />
          </label>
          <label className="grid gap-1 sm:row-start-4 sm:col-span-2">
            {t("edit.note")}
            <Textarea
              maxLength={5000}
              {...form.register(`passengers.${index}.note`)}
            />
          </label>
          <PublicButton
            type="button"
            variant="outline"
            withArrow={false}
            className="w-fit"
            aria-label={t("edit.removePassenger", { index: index + 1 })}
            onClick={() => remove(index)}
          >
            {t("edit.remove")}
          </PublicButton>
        </fieldset>
      ))}
      <SaveBookingDetails
        pending={update.isPending}
        error={
          invalidPassengers
            ? t("edit.invalidPassengers")
            : update.isError
              ? t("edit.saveError")
              : undefined
        }
        close={close}
      />
    </form>
  );
}
