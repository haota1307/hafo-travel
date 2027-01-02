"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { HttpError } from "@/lib/http";

import { Button } from "@/components/ui/button";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";

import {
  useConfirmDeparture,
  useDepartureReadiness,
} from "../departure-operations.queries";

export function DepartureReadiness({
  reader,
  id,
  permissions,
}: {
  reader: DepartureReader;
  id: string;
  permissions: string[];
}) {
  const t = useTranslations("dashboard.departureOperations.readiness");
  const bookings = usePagePermissions("bookings", permissions);
  const common = useTranslations("dashboardCommon");
  const { container } = useDashboardLayout();
  const readiness = useDepartureReadiness(reader, id);
  const confirmation = useConfirmDeparture(reader, id);
  const [reviewed, setReviewed] = useState<typeof readiness.data>();
  const result =
    readiness.isSuccess && !readiness.isFetching ? readiness.data : undefined;
  const confirmationError =
    confirmation.error instanceof HttpError && confirmation.error.status === 409
      ? confirmation.error.message === "DEPARTURE_CONFIRMATION_BLOCKED"
        ? "confirmationBlocked"
        : "manifestChanged"
      : "confirmationFailed";

  function checkReadiness() {
    confirmation.reset();
    void readiness.refetch();
  }

  function confirm() {
    if (!reviewed) {
      return;
    }

    confirmation.mutate(
      {
        manifestRevision: reviewed.manifestRevision,
        confirmedAbsentCount: reviewed.unmarkedPassengers,
      },
      {
        onError: () => {
          setReviewed(undefined);
          void readiness.refetch();
        },
      },
    );
  }

  return (
    <section className="grid gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{t("title")}</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={checkReadiness}
          disabled={readiness.isFetching || confirmation.isPending}
        >
          {readiness.data ? t("checkAgain") : t("check")}
        </Button>
      </div>
      {readiness.isFetching && <p role="status">{t("checking")}</p>}
      {readiness.isError && !readiness.isFetching && (
        <p role="alert" className="text-destructive">
          {t("failed")}
        </p>
      )}
      {confirmation.isError && (
        <p role="alert" className="text-destructive">
          {t(confirmationError)}
        </p>
      )}
      {confirmation.isError && (
        <p role="alert" className="text-destructive">
          {t(confirmationError)}
        </p>
      )}
      {result && (
        <>
          <p role="status">{result.ready ? t("ready") : t("blocked")}</p>
          {result.ready && result.unmarkedPassengers > 0 && (
            <p className="text-sm text-muted-foreground">
              {t("unmarked", { count: result.unmarkedPassengers })}
            </p>
          )}
          {result.ready && (
            <div>
              <Button
                size="sm"
                onClick={() => setReviewed(result)}
                disabled={confirmation.isPending}
              >
                {t("confirm")}
              </Button>
            </div>
          )}
          {result.blockers.length > 0 && (
            <ul className="divide-y rounded-md border">
              {result.blockers.map((blocker) => {
                const canHandle =
                  blocker.type === "active_hold"
                    ? bookings.can("booking.confirm") ||
                      bookings.can("booking.cancel")
                    : bookings.can(
                        blocker.type === "cancellation"
                          ? "booking.cancel"
                          : "booking.change_departure",
                      );

                return (
                  <li
                    className="flex flex-wrap items-start justify-between gap-2 p-3 text-sm"
                    key={blocker.requestId ?? blocker.bookingId}
                  >
                    <div className="grid gap-1">
                      <span className="font-medium">
                        <DashboardRecordLink
                          href={
                            canHandle
                              ? dashboardPath("bookings", blocker.bookingId)
                              : undefined
                          }
                          label={t("openBooking") + " " + blocker.bookingCode}
                        >
                          {blocker.bookingCode}
                        </DashboardRecordLink>
                        {" · "}
                        {t(blocker.type)}
                      </span>
                      {blocker.holdExpiresAt && (
                        <span className="text-muted-foreground">
                          {t("holdExpires", {
                            time: formatDateTime(blocker.holdExpiresAt),
                          })}
                        </span>
                      )}
                      {blocker.requestId && blocker.expiresOn && (
                        <span className="text-muted-foreground break-all">
                          {t("requestExpires", {
                            id: blocker.requestId,
                            date: formatDateOnly(blocker.expiresOn),
                          })}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {reviewed && (
        <ConfirmDialog
          portalContainer={container}
          title={t("confirm")}
          description={
            reviewed.unmarkedPassengers > 0
              ? t("confirmAbsent", { count: reviewed.unmarkedPassengers })
              : t("confirmClose")
          }
          cancelLabel={common("cancel")}
          confirmLabel={t("confirm")}
          pending={confirmation.isPending}
          onCancel={() => setReviewed(undefined)}
          onConfirm={confirm}
        />
      )}
    </section>
  );
}
