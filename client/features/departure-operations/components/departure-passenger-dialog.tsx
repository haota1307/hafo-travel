"use client";

import { useDiscardChanges } from "@/components/shared/use-discard-dialog";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  passengerAgeGroup,
  passengerGroups,
  passengerSchema,
  passengerChanged,
  type BookingPassenger,
} from "@/features/bookings/bookings.schema";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { FormDatePicker } from "@/features/dashboard/components/form-date-picker";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { HttpError } from "@/lib/http";

import type {
  DepartureManifestGroup,
  DeparturePassengerAction,
} from "../departure-manifest.schema";
import { useUpdateDeparturePassenger } from "../departure-operations.queries";

export function DeparturePassengerDialog({
  reader,
  departureId,
  departureDate,
  locale,
  group,
  row,
  action,
  quickAdd = false,
  onClose,
}: {
  reader: DepartureReader;
  departureId: string;
  departureDate: string;
  locale: string;
  group: DepartureManifestGroup;
  row: DepartureManifestGroup["rows"][number];
  action: DeparturePassengerAction;
  quickAdd?: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations.manifest");
  const booking = useTranslations("dashboard.booking");
  const common = useTranslations("dashboard");
  const { container } = useDashboardLayout();
  const [passenger, setPassenger] = useState<BookingPassenger>(() =>
    action === "edit"
      ? {
          name: row.name ?? "",
          ageGroup: row.ageGroup,
          dateOfBirth: row.dateOfBirth || undefined,
          gender: row.gender || undefined,
          phoneNumber: row.phoneNumber,
          note: row.note,
        }
      : { name: "", ageGroup: row.ageGroup },
  );
  const [initialPassenger] = useState(passenger);
  const { leave, dialog } = useDiscardChanges(
    passengerChanged(initialPassenger, passenger),
  );
  const [confirmPresentRemoval, setConfirmPresentRemoval] = useState(false);
  const save = useUpdateDeparturePassenger(
    reader,
    departureId,
    group.bookingId,
    locale,
  );
  const ageRules = group.guestAgeRules ?? { childMinAge: 2, adultMinAge: 12 };
  const availableGroups = new Set(
    group.rows
      .filter(
        (item) =>
          item.slotKey ||
          (row.passengerId && item.passengerId === row.passengerId),
      )
      .map(({ ageGroup }) => ageGroup),
  );
  const hasSeat = availableGroups.has(passenger.ageGroup);
  const isRemove = action === "remove";
  const requiresConfirmation =
    (isRemove || action === "replace") && row.attendanceStatus === "present";

  function update(changes: Partial<BookingPassenger>) {
    setPassenger((current) => ({ ...current, ...changes }));
    save.reset();
  }

  function submit() {
    const result = passengerSchema.omit({ id: true }).safeParse(passenger);

    if (
      save.isPending ||
      (requiresConfirmation && !confirmPresentRemoval) ||
      (!isRemove && (!result.success || !hasSeat))
    ) {
      return;
    }

    save.mutate(
      {
        action,
        passengerId: row.passengerId,
        confirmPresentRemoval: requiresConfirmation
          ? confirmPresentRemoval
          : undefined,
        passenger: !isRemove && result.success ? result.data : undefined,
      },
      {
        onSuccess: () => {
          toast.add({ type: "success", title: booking("passengersSaved") });
          onClose();
        },
      },
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) {
          leave(onClose);
        }
      }}
    >
      <DialogContent
        portalContainer={container}
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-lg"
      >
        {dialog}
        <DialogHeader>
          <DialogTitle>{t(`actionsByType.${action}`)}</DialogTitle>
          {action !== "add" && (
            <DialogDescription>
              {action === "edit"
                ? group.bookingCode
                : t(
                    action === "remove"
                      ? "removeDescription"
                      : "replaceDescription",
                    {
                      name: row.name ?? "",
                      code: group.bookingCode,
                    },
                  )}
            </DialogDescription>
          )}
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {!isRemove && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="manifest-passenger-name">
                  {booking("passengerName")}{" "}
                  <span className="text-destructive">*</span>
                </FieldLabel>
                <Input
                  id="manifest-passenger-name"
                  required
                  maxLength={200}
                  disabled={save.isPending}
                  value={passenger.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
              {!quickAdd && (
                <Field>
                  <FieldLabel htmlFor="manifest-passenger-birth">
                    {booking("dateOfBirth")}
                  </FieldLabel>
                  <FormDatePicker
                    id="manifest-passenger-birth"
                    label={booking("dateOfBirth")}
                    value={passenger.dateOfBirth}
                    onChange={(dateOfBirth) =>
                      update({
                        dateOfBirth: dateOfBirth || undefined,
                        ageGroup: dateOfBirth
                          ? passengerAgeGroup(dateOfBirth, {
                              departureDate,
                              guestAgeRules: ageRules,
                            })
                          : passenger.ageGroup,
                      })
                    }
                    onBlur={() => {}}
                    ref={null}
                    disabled={save.isPending}
                    invalid={false}
                    max={new Date(`${departureDate}T00:00:00`)}
                  />
                </Field>
              )}
              <FormCombobox
                name="manifest-passenger-age-group"
                label={booking("ageGroup")}
                searchable={false}
                required
                disabled={save.isPending || Boolean(passenger.dateOfBirth)}
                options={passengerGroups.map((value) => ({
                  value,
                  label: booking(value),
                  disabled: !availableGroups.has(value),
                }))}
                selection={{
                  value: passenger.ageGroup,
                  invalid: !hasSeat,
                  onBlur: () => {},
                  onChange: (value) =>
                    update({ ageGroup: value as BookingPassenger["ageGroup"] }),
                }}
              />
              {!quickAdd && (
                <>
                  <FormCombobox
                    name="manifest-passenger-gender"
                    label={booking("gender")}
                    searchable={false}
                    disabled={save.isPending}
                    options={[
                      { value: "", label: t("unspecifiedGender") },
                      ...(["male", "female", "other"] as const).map(
                        (value) => ({
                          value,
                          label: booking(value),
                        }),
                      ),
                    ]}
                    selection={{
                      value: passenger.gender ?? "",
                      invalid: false,
                      onBlur: () => {},
                      onChange: (value) =>
                        update({
                          gender: (value ||
                            undefined) as BookingPassenger["gender"],
                        }),
                    }}
                  />
                  <Field>
                    <FieldLabel htmlFor="manifest-passenger-phone">
                      {booking("phoneNumber")}
                    </FieldLabel>
                    <Input
                      id="manifest-passenger-phone"
                      type="tel"
                      maxLength={40}
                      disabled={save.isPending}
                      value={passenger.phoneNumber ?? ""}
                      onChange={(event) =>
                        update({ phoneNumber: event.target.value })
                      }
                    />
                  </Field>
                  <Field className="sm:col-span-2">
                    <FieldLabel htmlFor="manifest-passenger-note">
                      {booking("passengerNote")}
                    </FieldLabel>
                    <Textarea
                      id="manifest-passenger-note"
                      maxLength={5000}
                      disabled={save.isPending}
                      value={passenger.note ?? ""}
                      onChange={(event) => update({ note: event.target.value })}
                    />
                  </Field>
                </>
              )}
            </div>
          )}
          {!isRemove && !hasSeat && (
            <p role="alert" className="text-destructive">
              {booking("passengerLimit", {
                group: booking(passenger.ageGroup),
              })}
            </p>
          )}
          {requiresConfirmation && (
            <Field orientation="horizontal">
              <Checkbox
                id="confirm-present-removal"
                checked={confirmPresentRemoval}
                onCheckedChange={setConfirmPresentRemoval}
                disabled={save.isPending}
              />
              <FieldLabel htmlFor="confirm-present-removal">
                {booking("confirmPresentRemoval", { count: 1 })}
              </FieldLabel>
            </Field>
          )}
          {save.isError && (
            <p role="alert" className="text-destructive">
              {save.error instanceof HttpError && save.error.status === 400
                ? booking("passengersInvalid")
                : booking("passengerSaveError")}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => leave(onClose)}
            >
              {common("cancel")}
            </Button>
            <Button
              type="submit"
              variant={isRemove ? "destructive" : "default"}
              disabled={
                save.isPending ||
                (requiresConfirmation && !confirmPresentRemoval) ||
                (!isRemove && (!passenger.name.trim() || !hasSeat))
              }
            >
              {save.isPending
                ? booking("saving")
                : isRemove
                  ? t("actionsByType.remove")
                  : booking("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
