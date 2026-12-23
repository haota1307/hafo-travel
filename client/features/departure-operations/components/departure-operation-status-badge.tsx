"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DepartureOperationStatus } from "../departure-operations.schema";

const variants = {
  preparing: "secondary",
  gathering: "outline",
  departed: "default",
} as const;

export function DepartureOperationStatusBadge({
  status,
}: {
  status: DepartureOperationStatus;
}) {
  const t = useTranslations("dashboard.departureOperations.statuses");

  return <Badge variant={variants[status]}>{t(status)}</Badge>;
}
