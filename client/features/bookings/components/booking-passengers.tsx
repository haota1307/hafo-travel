"use client";

import { useCallback, useState } from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { DashboardEditFooter } from "@/features/dashboard/components/dashboard-sheet";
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
import {
  AttendanceBadge,
  PassengerProgress,
} from "@/features/departure-operations/components/passenger-status";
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
    "dashboard.departureOperations.attendance",
  );
  const format = useFormatter();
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
      <PassengerProgress
        label="booking"
        complete={booking.passengers.length}
        total={total}
      />
    </p>
  );

  if (!editable) {
    return (
      <div className="grid min-w-0 gap-4">
        {progress}
        <div className="flex max-h-[60dvh] min-w-0 overflow-hidden rounded-lg border [&>[data-slot=table-container]]:overflow-auto">
          <Table className="min-w-3xl">
            <TableHeader className="sticky top-0 z-10 bg-popover">
              <TableRow>
                <TableHead scope="col" className="w-12 text-center">
                  {t("passengerIndex")}
                </TableHead>
                <TableHead scope="col" className="min-w-40">
                  {t("passengerName")}
                </TableHead>
                <TableHead scope="col">{t("dateOfBirth")}</TableHead>
                <TableHead scope="col">{t("ageGroup")}</TableHead>
                <TableHead scope="col">{t("gender")}</TableHead>
                <TableHead scope="col">{t("phoneNumber")}</TableHead>
                <TableHead scope="col">{attendance("tab")}</TableHead>
                <TableHead scope="col">{t("passengerNote")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {booking.passengers.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="h-20 text-center text-muted-foreground"
                  >
                    {t("noPassengers")}
                  </TableCell>
                </TableRow>
              )}
              {booking.passengers.map((passenger, index) => (
                <TableRow key={passenger.id ?? index}>
                  <TableCell className="text-center text-muted-foreground tabular-nums">
                    {format.number(index + 1)}
                  </TableCell>
                  <TableCell className="font-medium">
                    {passenger.name}
                  </TableCell>
                  <TableCell>
                    {passenger.dateOfBirth &&
                      formatDateOnly(passenger.dateOfBirth)}
                  </TableCell>
                  <TableCell>{t(passenger.ageGroup)}</TableCell>
                  <TableCell>{t(passenger.gender || "other")}</TableCell>
                  <TableCell>{passenger.phoneNumber}</TableCell>
                  <TableCell>
                    {passenger.attendanceStatus && (
                      <AttendanceBadge status={passenger.attendanceStatus} />
                    )}
                  </TableCell>
                  <TableCell className="min-w-32 max-w-96 whitespace-pre-wrap wrap-anywhere">
                    {passenger.note}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
      className="flex grow shrink-0 flex-col gap-4"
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
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <dl
          className="flex flex-wrap gap-x-5 gap-y-1 tabular-nums"
          aria-live="polite"
        >
          <div className="flex items-baseline gap-1.5 border-e pe-5">
            <dt>{t("passengerTotal")}</dt>
            <dd className="font-semibold">
              <PassengerProgress complete={passengers.length} total={total} />
            </dd>
          </div>
          {passengerGroups.map((group) => {
            const count = booking[`${group}Count`];

            return (
              <div key={group} className="flex items-baseline gap-1.5">
                <dt className="text-muted-foreground">{t(group)}</dt>
                <dd className="font-semibold">
                  <PassengerProgress
                    complete={count - remaining[group]}
                    total={count}
                  />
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
      <div className="flex max-h-[60dvh] min-w-0 overflow-hidden rounded-lg border [&>[data-slot=table-container]]:scroll-pt-10 [&>[data-slot=table-container]]:overflow-auto">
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
      <DashboardEditFooter
        pending={save.isPending}
        onCancel={() => onClose?.()}
        start={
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
        }
      />
    </form>
  );
}
