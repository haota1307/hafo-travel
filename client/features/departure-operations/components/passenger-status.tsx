"use client";

import { useFormatter, useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import type { DepartureAttendanceStatus } from "../departure-attendance.schema";

const attendanceTones = {
  present: "success",
  absent: "error",
  unmarked: "neutral",
} as const;

export function AttendanceBadge({
  status,
  className,
}: {
  status: DepartureAttendanceStatus;
  className?: string;
}) {
  const t = useTranslations(
    "dashboard.departureOperations.attendance.statuses",
  );

  return (
    <StatusBadge tone={attendanceTones[status]} className={className}>
      {t(status)}
    </StatusBadge>
  );
}

export function PassengerProgress({
  complete,
  total,
  label,
}: {
  complete: number;
  total: number;
  label?: "booking" | "departureOperations" | "departureOperations.attendance";
}) {
  const format = useFormatter();
  const t = useTranslations("dashboard");
  const count = (value: React.ReactNode) =>
    complete !== total ? (
      <span className="font-medium text-destructive">{value}</span>
    ) : (
      value
    );

  if (label) {
    return t.rich(label + ".passengerProgress", { count, complete, total });
  }

  return (
    <>
      {count(format.number(complete))}/{format.number(total)}
    </>
  );
}
