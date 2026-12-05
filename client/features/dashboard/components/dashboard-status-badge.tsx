"use client";

import { useTranslations } from "next-intl";
import {
  StatusBadge,
  type StatusBadgeTone,
} from "@/components/shared/status-badge";

const statusTones: Partial<Record<string, StatusBadgeTone>> = {
  info: "info",
  warning: "warning",
  published: "success",
  cancelled: "error",
  active: "success",
  confirmed: "success",
  paid: "success",
  open: "success",
  review: "warning",
  pending: "warning",
  working: "info",
  closed: "success",
  new: "error",
  invited: "info",
  locked: "error",
  refunded: "info",
  full: "warning",
};

export function DashboardStatusBadge({ status }: { status: string }) {
  const t = useTranslations("dashboard.statuses");

  return (
    <StatusBadge tone={statusTones[status] ?? "neutral"}>
      {t(status)}
    </StatusBadge>
  );
}
