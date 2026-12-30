"use client";

import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import type { OperationItem } from "../sagas.schema";

export function OperationProgress({ items }: { items?: OperationItem[] }) {
  const t = useTranslations("operationProgress");

  if (!items?.length) {
    return null;
  }

  return (
    <ul
      className="grid max-h-56 gap-2 overflow-y-auto text-sm"
      aria-live="polite"
    >
      {items.map(({ operation, status, reference, runId }, index) => (
        <li
          key={runId ?? index}
          className="flex flex-wrap items-center gap-2 rounded-lg border p-3"
        >
          <StatusBadge
            tone={
              status === "review"
                ? "warning"
                : status === "completed"
                  ? "success"
                  : "info"
            }
          >
            {t(status)}
          </StatusBadge>
          <span className="min-w-44 flex-1">
            {reference && <strong>{reference} · </strong>}
            {t(
              status === "completed"
                ? "cancellationCompleted"
                : operation + "." + status,
            )}
          </span>
          {runId && (
            <DashboardRecordLink href={`/dashboard/sagas?record=${runId}`}>
              {t("details")}
            </DashboardRecordLink>
          )}
        </li>
      ))}
    </ul>
  );
}
