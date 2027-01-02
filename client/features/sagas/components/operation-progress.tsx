"use client";

import { Button } from "@/components/ui/button";
import { useRetryAdjustment } from "../sagas.queries";
import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/shared/status-badge";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import type { OperationItem } from "../sagas.schema";

export function OperationProgress({ items }: { items?: OperationItem[] }) {
  const retry = useRetryAdjustment();
  const t = useTranslations("operationProgress");

  if (!items?.length) {
    return null;
  }

  return (
    <ul
      className="grid max-h-56 gap-2 overflow-y-auto text-sm"
      aria-live="polite"
    >
      {items.map(
        (
          { operation, status, reference, runId, adjustmentId, step },
          index,
        ) => (
          <li
            key={runId ?? index}
            className="flex flex-wrap items-center gap-2 rounded-lg border p-3"
          >
            <StatusBadge
              tone={
                ["review", "failed", "requires_intervention"].includes(status)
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
            {adjustmentId && step && (
              <Button
                size="sm"
                variant="outline"
                disabled={retry.isPending}
                onClick={() => retry.mutate({ id: adjustmentId, step })}
              >
                {t("retryAdjustment")}
              </Button>
            )}
            {retry.isError && retry.variables.id === adjustmentId && (
              <span role="alert">{t("retryFailed")}</span>
            )}
            {runId && (
              <DashboardRecordLink href={`/dashboard/sagas?record=${runId}`}>
                {t("details")}
              </DashboardRecordLink>
            )}
          </li>
        ),
      )}
    </ul>
  );
}
