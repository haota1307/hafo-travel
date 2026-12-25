"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { PageError } from "@/components/shared/page-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { HttpError } from "@/lib/http";

import { DepartureAttendanceStatusSchema } from "../departure-attendance.schema";
import type { DepartureManifestGroup } from "../departure-manifest.schema";
import {
  useDepartureManifest,
  useUpdateDepartureAttendance,
} from "../departure-operations.queries";
import { DeparturePassengerDialog } from "./departure-passenger-dialog";

export function DepartureAttendance({
  reader,
  id,
  locale,
  departureDate,
  canMark,
  canUpdate,
}: {
  reader: DepartureReader;
  id: string;
  locale: string;
  departureDate: string;
  canMark: boolean;
  canUpdate: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const booking = useTranslations("dashboard.booking");
  const formatter = useFormatter();
  const query = useDepartureManifest(reader, id, locale);
  const update = useUpdateDepartureAttendance(reader, id, locale);
  const [marking, setMarking] = useState(false);
  const [slot, setSlot] = useState<{
    group: DepartureManifestGroup;
    row: DepartureManifestGroup["rows"][number];
  }>();

  if (query.isError) {
    return (
      <PageError
        status={
          query.error instanceof HttpError ? query.error.status : undefined
        }
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  if (query.isPending) {
    return <p role="status">{t("manifest.loading")}</p>;
  }

  if (!query.data.length) {
    return <p>{t("manifest.empty")}</p>;
  }

  const statuses = DepartureAttendanceStatusSchema.options;

  return (
    <div className="space-y-3">
      {canMark && (
        <Button
          variant="outline"
          disabled={update.isPending}
          onClick={() => setMarking(!marking)}
        >
          {t(marking ? "finishAttendance" : "markAttendance")}
        </Button>
      )}
      {query.data.map((group) => {
        const missing = group.rows.filter((row) => row.slotKey);
        const named = group.rows.length - missing.length;

        return (
          <section key={group.bookingId} className="rounded-lg border">
            <header className="space-y-2 border-b bg-muted/30 px-4 py-3">
              <h2 className="font-semibold">
                {group.bookingCode} · {group.contactName}
              </h2>
              {group.remainingVnd > 0 && (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  {t("manifest.balance", {
                    amount: formatter.number(group.remainingVnd, {
                      style: "currency",
                      currency: "VND",
                    }),
                  })}
                </p>
              )}
              {canMark && marking && (
                <>
                  <div
                    role="group"
                    aria-label={t("attendance.group", {
                      code: group.bookingCode,
                    })}
                    className="flex flex-wrap gap-2"
                  >
                    {statuses.map((status) => (
                      <Button
                        key={status}
                        size="sm"
                        variant="outline"
                        disabled={
                          update.isPending || (status === "present" && !named)
                        }
                        onClick={() =>
                          update.mutate({ bookingId: group.bookingId, status })
                        }
                      >
                        {t(`attendance.groupActions.${status}`)}
                      </Button>
                    ))}
                  </div>
                  {!!missing.length && (
                    <p className="text-sm text-muted-foreground">
                      {t("attendance.missing", { count: missing.length })}
                    </p>
                  )}
                </>
              )}
              {update.isError &&
                update.variables?.bookingId === group.bookingId && (
                  <p role="alert" className="text-sm text-destructive">
                    {t("attendance.saveFailed")}
                  </p>
                )}
            </header>
            <ul className="divide-y">
              {group.rows.map((row) => (
                <li
                  key={row.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="font-medium">
                      {row.name ?? t("manifest.unfilled")}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {booking(row.ageGroup)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canMark && marking ? (
                      <div
                        role="group"
                        aria-label={t("attendance.individual", {
                          name: row.name ?? t("manifest.unfilled"),
                        })}
                        className="flex flex-wrap gap-2"
                      >
                        {statuses.map((status) => (
                          <Button
                            key={status}
                            size="sm"
                            variant={
                              row.attendanceStatus === status
                                ? "default"
                                : "outline"
                            }
                            aria-pressed={row.attendanceStatus === status}
                            disabled={
                              update.isPending ||
                              (status === "present" && !row.passengerId)
                            }
                            onClick={() =>
                              update.mutate({
                                bookingId: group.bookingId,
                                rowKey: row.key,
                                status,
                              })
                            }
                          >
                            {t(`attendance.statuses.${status}`)}
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <Badge variant="secondary">
                        {t(`attendance.statuses.${row.attendanceStatus}`)}
                      </Badge>
                    )}
                    {canUpdate &&
                      row.slotKey &&
                      row ===
                        missing.findLast(
                          (item) => item.ageGroup === row.ageGroup,
                        ) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSlot({ group, row })}
                        >
                          <Plus />
                          {t("manifest.actionsByType.add")}
                        </Button>
                      )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {canUpdate && slot && (
        <DeparturePassengerDialog
          reader={reader}
          departureId={id}
          departureDate={departureDate}
          locale={locale}
          group={slot.group}
          row={slot.row}
          action="add"
          quickAdd
          onClose={() => setSlot(undefined)}
        />
      )}
    </div>
  );
}
