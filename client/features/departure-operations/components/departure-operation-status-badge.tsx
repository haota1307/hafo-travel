"use client";

import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import type { DepartureOperationStatus } from "../departure-operations.schema";

const tones = {
  preparing: "neutral",
  gathering: "warning",
  departed: "info",
  completed: "success",
  cancelled: "error",
} as const;

export function DepartureOperationStatusBadge({
  status,
}: {
  status: DepartureOperationStatus;
}) {
  const t = useTranslations("dashboard.departureOperations.statuses");

  return <StatusBadge tone={tones[status]}>{t(status)}</StatusBadge>;
}
