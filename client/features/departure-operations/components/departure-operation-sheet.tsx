"use client";

import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";

import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CancellationCases } from "./cancellation-cases";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";

import { departureOperationsApi } from "../departure-operations.api";
import {
  useDepartureOperation,
  useStartDepartureGathering,
} from "../departure-operations.queries";
import { DepartureAttendance } from "./departure-attendance";
import { DepartureManifest } from "./departure-manifest";
import { DepartureMeetingSection } from "./departure-meeting-section";
import { DepartureNotifications } from "./departure-notifications";
import { DepartureTasks } from "./departure-tasks";
import { DepartureCompletion } from "./departure-completion";
import { DepartureOperationHistory } from "./departure-operation-history";
import { DepartureReadiness } from "./departure-readiness";
import { DepartureCancellation } from "./departure-cancellation";
import { DepartureReopen } from "./departure-reopen";
import { DepartureOperatorForm } from "./departure-operator-form";
import { DepartureOperationStatusBadge } from "./departure-operation-status-badge";

export function DepartureOperationSheet({
  reader,
  permissions,
  id,
  initialTab,
  onClose,
}: {
  reader: DepartureReader;
  permissions: string[];
  id: string;
  initialTab?: "tasks" | "overview";
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const access = usePagePermissions("departure-operations", permissions);
  const query = useDepartureOperation(
    reader,
    id,
    locale,
    access.canViewDetails,
  );
  const gathering = useStartDepartureGathering(reader, id);
  const exportManifest = useMutation({
    mutationFn: () => departureOperationsApi.exportManifest(id, locale),
  });

  const operation = access.canViewDetails ? query.data : undefined;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const canUpdatePassengers =
    permissions.includes("booking.update") &&
    operation !== undefined &&
    operation.operationStatus !== "completed" &&
    operation.operationStatus !== "departed" &&
    operation.operationStatus !== "cancelled" &&
    operation.departureDate >= today;

  return (
    <DashboardSheet onClose={onClose} pending={gathering.isPending}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetTitle className="text-xl font-semibold">
          {operation?.code ?? t("detail")}
        </SheetTitle>
        {operation?.tourTitle && (
          <SheetDescription>{operation.tourTitle}</SheetDescription>
        )}
      </SheetHeader>
      <div className="space-y-4 px-5 pb-6">
        {!access.canViewDetails ? (
          <PageError status={403} className="min-h-44" />
        ) : query.isError ? (
          <PageError
            status={
              query.error instanceof HttpError ? query.error.status : undefined
            }
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
            className="min-h-44"
          />
        ) : operation ? (
          <>
            {access.can("departure_operation.export") && (
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  disabled={exportManifest.isPending}
                  onClick={() => exportManifest.mutate()}
                >
                  <Download />
                  {t(
                    exportManifest.isPending
                      ? "exportingManifest"
                      : "exportManifest",
                  )}
                </Button>
              </div>
            )}
            {exportManifest.isError &&
              access.can("departure_operation.export") && (
                <p role="alert" className="text-sm text-destructive">
                  {t("exportManifestFailed")}
                </p>
              )}
            <Tabs defaultValue={initialTab ?? "overview"}>
              <TabsList className="h-auto max-w-full flex-wrap">
                <TabsTrigger value="overview">{t("overview")}</TabsTrigger>
                <TabsTrigger value="manifest">{t("manifest.tab")}</TabsTrigger>
                <TabsTrigger value="attendance">
                  {t("attendance.tab")}
                </TabsTrigger>
                <TabsTrigger value="notifications">
                  {t("notifications.tab")}
                </TabsTrigger>
                {operation.operationStatus === "cancelled" && (
                  <TabsTrigger value="cases">{t("cases.title")}</TabsTrigger>
                )}
                <TabsTrigger value="tasks">{t("tasks.title")}</TabsTrigger>
                <TabsTrigger value="history">{t("history")}</TabsTrigger>
              </TabsList>
              <TabsContent value="overview" className="grid gap-4">
                <dl className="grid gap-4 rounded-lg border p-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-muted-foreground">{t("date")}</dt>
                    <dd className="mt-1 font-medium">
                      <time dateTime={operation.departureDate}>
                        {formatDateOnly(operation.departureDate)}
                      </time>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {t("confirmedSeats")}
                    </dt>
                    <dd className="mt-1 font-medium">
                      {format.number(operation.confirmedSeats)}/
                      {format.number(operation.capacity)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {t("passengerInformation")}
                    </dt>
                    <dd className="mt-1 font-medium">
                      {t("passengerProgress", {
                        complete: operation.completePassengers,
                        total: operation.confirmedSeats,
                      })}
                      <span className="block text-muted-foreground">
                        {t("missingPassengerCount", {
                          count: operation.missingPassengers,
                        })}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {t("attendance.tab")}
                    </dt>
                    <dd className="mt-1 font-medium">
                      {t("attendance.presentCount", {
                        count: operation.presentPassengers,
                        total: operation.confirmedSeats,
                      })}
                      <span className="block text-muted-foreground">
                        {t("attendance.unmarkedCount", {
                          count: operation.unmarkedPassengers,
                        })}
                        {" · "}
                        {t("attendance.absentCount", {
                          count: operation.absentPassengers,
                        })}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("status")}</dt>
                    <dd className="mt-1">
                      <DepartureOperationStatusBadge
                        status={operation.operationStatus}
                      />
                      {access.can("departure_operation.attendance") &&
                        operation.canStartGathering && (
                          <Button
                            size="sm"
                            className="mt-2 flex"
                            onClick={() => gathering.mutate()}
                            disabled={gathering.isPending}
                          >
                            {t("startGathering")}
                          </Button>
                        )}
                      {gathering.isError && (
                        <p role="alert" className="mt-2 text-destructive">
                          {t("startGatheringFailed")}
                        </p>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("operator")}</dt>
                    <dd className="mt-1 font-medium">
                      {operation.operatorName ?? t("unassignedOperator")}
                    </dd>
                  </div>
                </dl>
                {operation.operationStatus === "gathering" &&
                  access.can("departure_operation.confirm") && (
                    <DepartureReadiness
                      reader={reader}
                      id={id}
                      permissions={permissions}
                    />
                  )}
                {operation.canCancel &&
                  access.can("departure_operation.update") && (
                    <DepartureCancellation reader={reader} id={id} />
                  )}
                {operation.operationStatus === "departed" &&
                  access.can("departure_operation.reopen") && (
                    <DepartureReopen reader={reader} id={id} />
                  )}
                {(operation.operationStatus === "departed" ||
                  operation.operationStatus === "completed") && (
                  <DepartureCompletion
                    permissions={permissions}
                    key={id + operation.operationStatus}
                    operation={operation}
                    reader={reader}
                    canEdit={access.can("departure_operation.update")}
                  />
                )}
                <DepartureMeetingSection
                  reader={reader}
                  locale={locale}
                  operation={operation}
                  canNotify={
                    access.can("departure_operation.notify") &&
                    operation.operationStatus !== "completed" &&
                    operation.operationStatus !== "departed" &&
                    operation.operationStatus !== "cancelled"
                  }
                  canEdit={
                    access.can("departure_operation.update") &&
                    operation.operationStatus !== "completed" &&
                    operation.operationStatus !== "departed" &&
                    operation.operationStatus !== "cancelled"
                  }
                />
                {access.can("departure_operation.update") && (
                  <DepartureOperatorForm
                    key={operation.operatorId ?? ""}
                    reader={reader}
                    operation={operation}
                  />
                )}
              </TabsContent>
              <TabsContent value="manifest">
                <DepartureManifest
                  reader={reader}
                  id={id}
                  locale={locale}
                  departureDate={operation.departureDate}
                  canUpdate={canUpdatePassengers}
                />
              </TabsContent>
              <TabsContent value="attendance">
                <DepartureAttendance
                  reader={reader}
                  id={id}
                  locale={locale}
                  departureDate={operation.departureDate}
                  canMark={
                    access.can("departure_operation.attendance") &&
                    operation.operationStatus === "gathering"
                  }
                  canUpdate={
                    canUpdatePassengers &&
                    operation.operationStatus === "gathering"
                  }
                />
              </TabsContent>
              {operation.operationStatus === "cancelled" && (
                <TabsContent value="cases">
                  <CancellationCases
                    reader={reader}
                    departureId={id}
                    canEdit={access.can("departure_operation.update")}
                  />
                </TabsContent>
              )}
              <TabsContent value="tasks">
                <DepartureTasks
                  completed={operation.operationStatus === "completed"}
                  permissions={permissions}
                  reader={reader}
                  id={id}
                  canEdit={access.can("departure_operation.update")}
                />
              </TabsContent>
              <TabsContent value="history">
                <DepartureOperationHistory
                  reader={reader}
                  id={id}
                  locale={locale}
                />
              </TabsContent>
              <TabsContent value="notifications">
                <DepartureNotifications
                  reader={reader}
                  id={id}
                  canRetryCancellations={
                    operation.operationStatus === "cancelled" &&
                    access.can("departure_operation.update")
                  }
                  canNotify={access.can("departure_operation.notify")}
                  canCompose={
                    Boolean(operation.meeting) &&
                    operation.operationStatus !== "completed" &&
                    operation.operationStatus !== "departed" &&
                    operation.operationStatus !== "cancelled"
                  }
                  canComposeMissing={
                    operation.operationStatus !== "completed" &&
                    operation.operationStatus !== "departed" &&
                    operation.operationStatus !== "cancelled"
                  }
                />
              </TabsContent>
            </Tabs>
          </>
        ) : (
          <p role="status">{t("loading")}</p>
        )}
      </div>
    </DashboardSheet>
  );
}
