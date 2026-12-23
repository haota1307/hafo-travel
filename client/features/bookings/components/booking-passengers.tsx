"use client";

import { useCallback, useState } from "react";
import { useNow, useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { formatDateOnly } from "@/lib/format-date-time";
import {
  useUpdateBookingPassengers,
  type BookingReader,
} from "../bookings.queries";
import {
  passengerGroups,
  remainingPassengerSlots,
  validPassengers,
  type Booking,
  type BookingPassenger,
} from "../bookings.schema";
import { BookingPassengerFields } from "./booking-passenger-fields";

export function BookingPassengers({
  booking,
  reader,
  locale,
  canUpdate,
  onClose,
  onPendingChange,
  now,
}: {
  booking: Booking;
  reader: BookingReader;
  locale: string;
  canUpdate: boolean;
  onClose?: () => void;
  onPendingChange?: (pending: boolean) => void;
  now?: number;
}) {
  const t = useTranslations("dashboard.booking");
  const common = useTranslations("dashboard");
  const attendance = useTranslations(
    "dashboard.departureOperations.attendance.statuses",
  );
  const [original] = useState(booking.passengers);
  const [passengers, setPassengers] = useState(original);
  const [submitted, setSubmitted] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const save = useUpdateBookingPassengers(reader, locale);
  const current = useNow({ updateInterval: 1000 });
  const timestamp = now ?? current.getTime();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(timestamp);
  const editable =
    canUpdate &&
    booking.status !== "cancelled" &&
    booking.departureDate >= today &&
    (booking.status === "confirmed" ||
      Date.parse(booking.holdExpiresAt) > timestamp);
  const total = booking.adultCount + booking.childCount + booking.infantCount;
  const remove = useCallback((index: number) => {
    setPassengers((current) =>
      current.filter((_, position) => position !== index),
    );
  }, []);

  const change = useCallback((index: number, next: BookingPassenger) => {
    setPassengers((current) =>
      current.map((item, position) => (position === index ? next : item)),
    );
  }, []);

  const progress = (
    <p role="status" className="text-sm text-muted-foreground">
      {t("passengerProgress", {
        entered: booking.passengers.length,
        total,
      })}
    </p>
  );

  if (!editable) {
    return (
      <div className="grid gap-4 overflow-y-auto">
        {progress}
        <ul className="divide-y">
          {booking.passengers.map((passenger, index) => (
            <li
              key={passenger.id ?? index}
              className="grid gap-1 py-3 wrap-anywhere"
            >
              <p className="font-medium">
                {passenger.name} · {t(passenger.ageGroup)}
                {passenger.attendanceStatus && (
                  <Badge variant="secondary" className="ms-2">
                    {attendance(passenger.attendanceStatus)}
                  </Badge>
                )}
              </p>
              {passenger.dateOfBirth && (
                <p>
                  {t("dateOfBirth")}: {formatDateOnly(passenger.dateOfBirth)}
                </p>
              )}
              <p>
                {t("gender")}: {t(passenger.gender || "other")}
              </p>
              {passenger.phoneNumber && (
                <p>
                  {t("phoneNumber")}: {passenger.phoneNumber}
                </p>
              )}
              {passenger.note && (
                <p className="whitespace-pre-wrap">{passenger.note}</p>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const remaining = remainingPassengerSlots(passengers, booking);
  const available = passengerGroups.find((group) => remaining[group] > 0);
  const canAdd = !save.isPending && passengers.length < total && !!available;
  const organizer = passengers.findIndex(
    (passenger) =>
      passenger.name === booking.name &&
      (passenger.phoneNumber || "") === (booking.phoneNumber || ""),
  );

  function add(copy: boolean) {
    if (!canAdd || !available) {
      return;
    }

    setPassengers([
      ...passengers,
      {
        name: copy ? booking.name : "",
        phoneNumber: copy ? (booking.phoneNumber ?? "") : "",
        ageGroup: available,
      },
    ]);

    requestAnimationFrame(() => {
      document.getElementById(`passenger-${passengers.length}-name`)?.focus();
    });
  }

  function warnLimit(group: BookingPassenger["ageGroup"]) {
    toast.add({
      type: "error",
      title: t("passengerLimit", { group: t(group) }),
    });
  }

  const retainedPassengerIds = new Set(passengers.map(({ id }) => id));
  const removedPresentPassengers = booking.passengers.flatMap(
    ({ id, attendanceStatus }) =>
      id && attendanceStatus === "present" && !retainedPassengerIds.has(id)
        ? [id]
        : [],
  );

  function submit(confirmedPresentPassengerIds?: string[]) {
    if (save.isPending) {
      return;
    }
    if (
      JSON.stringify(
        original.map((passenger) => ({
          ...passenger,
          attendanceStatus: undefined,
        })),
      ) !==
      JSON.stringify(
        booking.passengers.map((passenger) => ({
          ...passenger,
          attendanceStatus: undefined,
        })),
      )
    ) {
      toast.add({ type: "error", title: t("passengerChanged") });

      return;
    }

    setSubmitted(true);
    const exceeded = passengerGroups.find((group) => remaining[group] < 0);

    if (exceeded) {
      warnLimit(exceeded);

      return;
    }

    const missing = passengers.findIndex((passenger) => !passenger.name.trim());

    if (missing >= 0) {
      document.getElementById(`passenger-${missing}-name`)?.focus();

      return;
    }
    if (!validPassengers(passengers, booking)) {
      toast.add({ type: "error", title: t("passengersInvalid") });

      return;
    }

    if (
      removedPresentPassengers.some(
        (id) => !confirmedPresentPassengerIds?.includes(id),
      )
    ) {
      setConfirmRemoval(true);

      return;
    }

    onPendingChange?.(true);
    save.mutate(
      { id: booking.id, passengers, confirmedPresentPassengerIds },
      {
        onSuccess: () => {
          toast.add({ type: "success", title: t("passengersSaved") });
          onClose?.();
        },
        onError: () =>
          toast.add({ type: "error", title: t("passengerSaveError") }),
        onSettled: () => onPendingChange?.(false),
      },
    );
  }

  return (
    <form
      className="flex min-h-0 flex-col"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <AlertDialog open={confirmRemoval} onOpenChange={setConfirmRemoval}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("confirmPresentRemovalTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmPresentRemoval", {
                count: removedPresentPassengers.length,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">
              {common("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              variant="destructive"
              onClick={() => {
                setConfirmRemoval(false);
                submit(removedPresentPassengers);
              }}
            >
              {common("save")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-3 px-5 py-4">
        <dl
          className="flex flex-wrap gap-x-5 gap-y-1 tabular-nums"
          aria-live="polite"
        >
          <div className="flex items-baseline gap-1.5 border-e pe-5">
            <dt>{t("passengerTotal")}</dt>
            <dd className="font-semibold">
              {passengers.length}/{total}
            </dd>
          </div>
          {passengerGroups.map((group) => {
            const count = booking[`${group}Count`];

            return (
              <div key={group} className="flex items-baseline gap-1.5">
                <dt className="text-muted-foreground">{t(group)}</dt>
                <dd
                  className={
                    remaining[group] < 0
                      ? "font-semibold text-destructive"
                      : count > 0 && remaining[group] === 0
                        ? "font-semibold text-emerald-800 dark:text-emerald-300"
                        : "font-semibold"
                  }
                >
                  {count - remaining[group]}/{count}
                </dd>
              </div>
            );
          })}
        </dl>
        <Button
          type="button"
          variant="outline"
          disabled={!canAdd}
          onClick={() => add(false)}
        >
          <Plus />
          {t("addPassenger")}
        </Button>
      </div>
      <div className="mx-5 flex min-h-0 overflow-hidden rounded-lg border [&>[data-slot=table-container]]:scroll-pt-10 [&>[data-slot=table-container]]:overflow-auto">
        <Table className="min-w-5xl table-fixed">
          <TableHeader className="sticky top-0 z-10 bg-popover">
            <TableRow>
              <TableHead className="w-12 text-center">
                {t("passengerIndex")}
              </TableHead>
              <TableHead className="w-[calc(50%-21.25rem)]">
                {t("passengerName")} <span className="text-destructive">*</span>
              </TableHead>
              <TableHead className="w-38">{t("dateOfBirth")}</TableHead>
              <TableHead className="w-36">
                {t("ageGroup")} <span className="text-destructive">*</span>
              </TableHead>
              <TableHead className="w-30">{t("gender")}</TableHead>
              <TableHead className="w-38">{t("phoneNumber")}</TableHead>
              <TableHead>{t("passengerNote")}</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">{t("removePassenger")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {passengers.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="h-20 text-center text-muted-foreground"
                >
                  {t("noPassengers")}
                </TableCell>
              </TableRow>
            )}
            {passengers.map((passenger, index) => (
              <BookingPassengerFields
                key={passenger.id ?? index}
                index={index}
                booking={booking}
                passenger={passenger}
                {...remaining}
                disabled={save.isPending}
                invalid={submitted && !passenger.name.trim()}
                onChange={change}
                onRemove={remove}
              />
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 p-5">
        <Field orientation="horizontal" className="w-auto">
          <Checkbox
            id="copy-booking-contact"
            checked={organizer >= 0}
            disabled={
              save.isPending ||
              (organizer < 0 && (!canAdd || !booking.name.trim()))
            }
            onCheckedChange={(checked) => {
              if (checked) {
                add(true);
              } else if (organizer >= 0) {
                remove(organizer);
              }
            }}
          />
          <FieldLabel htmlFor="copy-booking-contact">
            {t("copyContact")}
          </FieldLabel>
        </Field>
        <div className="ms-auto flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={save.isPending}
          >
            {common("cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t("saving") : t("save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
