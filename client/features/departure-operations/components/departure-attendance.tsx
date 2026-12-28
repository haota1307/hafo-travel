"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";

import {
  DepartureAttendanceStatusSchema,
  type DepartureAttendanceStatus,
} from "../departure-attendance.schema";
import { AttendanceBadge } from "./passenger-status";

export function DepartureAttendanceMenu({
  label,
  current,
  pending,
  canMarkPresent,
  onMark,
}: {
  label: string;
  current?: DepartureAttendanceStatus;
  pending: boolean;
  canMarkPresent: boolean;
  onMark: (status: DepartureAttendanceStatus) => void;
}) {
  const t = useTranslations("dashboard.departureOperations.attendance");
  const { container } = useDashboardLayout();

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        disabled={pending}
        aria-label={current ? `${label}, ${t(`statuses.${current}`)}` : label}
        render={
          <Button
            variant={current ? "ghost" : "outline"}
            size="sm"
            className={current && "px-0"}
          />
        }
      >
        {current ? <AttendanceBadge status={current} /> : label}
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-max"
        portalContainer={container}
      >
        {DepartureAttendanceStatusSchema.options.map((status) => (
          <DropdownMenuItem
            key={status}
            aria-current={current === status || undefined}
            disabled={pending || (status === "present" && !canMarkPresent)}
            onClick={() => onMark(status)}
          >
            {t(`${current ? "statuses" : "groupActions"}.${status}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
