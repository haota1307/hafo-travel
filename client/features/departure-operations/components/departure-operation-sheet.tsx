"use client";

import {
  DashboardSheet,
  DetailList,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";
import { useState } from "react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";

import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { PassengerProgress } from "./passenger-status";
import { CancellationCases } from "./cancellation-cases";
import { useOperationProgress } from "@/features/sagas/sagas.queries";
import { OperationProgress } from "@/features/sagas/components/operation-progress";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { formatDateOnly } from "@/lib/format-date-time";
import { HttpError } from "@/lib/http";

import {
  departureOperationSections,
  type DepartureOperationMode,
} from "../departure-operations.paths";
import {
  useDepartureOperation,
  useStartDepartureGathering,
} from "../departure-operations.queries";
import { DepartureManifest } from "./departure-manifest";
import {
  DepartureMeetingSection,
  DepartureOperationForm,
  type NoticeStep,
} from "./departure-meeting-section";
import { DepartureNotificationActions } from "./departure-notifications";
import { DepartureTasks } from "./departure-tasks";
import { DepartureCompletion } from "./departure-completion";
import { DepartureOperationHistory } from "./departure-operation-history";
import { DepartureReadiness } from "./departure-readiness";
import { DepartureCancellation } from "./departure-cancellation";
import { DepartureReopen } from "./departure-reopen";
import { DepartureOperationStatusBadge } from "./departure-operation-status-badge";

export function DepartureOperationSheet({
  reader,
  permissions,
  id,
  mode,
  showNotificationHistory,
  onClose,
  onModeChange,
}: {
  reader: DepartureReader;
  permissions: string[];
  id: string;
  mode: DepartureOperationMode;
  showNotificationHistory?: boolean;
  onClose: () => void;
  onModeChange: (mode: DepartureOperationMode) => void;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const nav = useTranslations("dashboard.nav");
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

  const operation = access.canViewDetails ? query.data : undefined;
  const [saving, setSaving] = useState(false);
  const [noticeStep, setNoticeStep] = useState<NoticeStep>("idle");
  const meetingPoints = usePagePermissions(
    "catalogs",
    permissions,
    "meetingPoints",
  );
  const canEdit = access.can("departure_operation.update");
  const canManageAttendance = access.can("departure_operation.attendance");
  const showEditor = operation && canEdit && mode === "edit";
  const section = departureOperationSections.find(
    ({ id }) =>
      id === mode &&
      (id !== "cases" || operation?.operationStatus === "cancelled"),
  );
  const progress = useOperationProgress(
    "departures",
    operation?.operationStatus === "cancelled" ? id : undefined,
    reader,
    permissions,
  );

  const showOverview = !showEditor && !section;
  const canEditMeeting =
    !!operation &&
    operation.operationStatus !== "completed" &&
    operation.operationStatus !== "departed" &&
    operation.operationStatus !== "cancelled";
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const canUpdatePassengers =
    permissions.includes("booking.update") &&
    canEditMeeting &&
    operation.departureDate >= today;
  const startGathering = canManageAttendance &&
    operation?.canStartGathering && (
      <Button
        size="sm"
        onClick={() => gathering.mutate()}
        disabled={gathering.isPending}
      >
        {t("startGathering")}
      </Button>
    );

  return (
    <DashboardSheet
      onClose={onClose}
      pending={saving || gathering.isPending}
      wide={section?.id === "passengers"}
    >
      <DashboardSheetHeader
        description={nav("departure-operations")}
        title={
          operation
            ? t(`sheetTitles.${section?.id ?? "detail"}`, {
                code: operation.code,
                tour: operation.tourTitle,
              })
            : t(section?.label ?? "detail")
        }
        badge={
          operation && (
            <DepartureOperationStatusBadge status={operation.operationStatus} />
          )
        }
      />
      <DashboardSheetBody>
        {!access.canViewDetails ? (
          <PageError status={403} className="min-h-44" />
        ) : showEditor ? (
          <DepartureOperationForm
            reader={reader}
            locale={locale}
            operation={operation}
            canEditMeeting={canEditMeeting}
            canCreatePoint={meetingPoints.canCreate}
            onPendingChange={setSaving}
            close={() => onModeChange("view")}
            onSaved={(scheduleChanged) => {
              onModeChange("view");
              setNoticeStep(
                scheduleChanged && access.can("departure_operation.notify")
                  ? "prompt"
                  : "idle",
              );
            }}
          />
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
            <OperationProgress items={progress.data} />
            {showOverview && (
              <>
                <DetailList
                  items={[
                    {
                      label: t("date"),
                      value: (
                        <>
                          <time dateTime={operation.departureDate}>
                            {formatDateOnly(operation.departureDate)}
                          </time>
                        </>
                      ),
                    },
                    {
                      label: t("confirmedSeats"),
                      value: (
                        <>
                          {format.number(operation.confirmedSeats)}/
                          {format.number(operation.capacity)}
                        </>
                      ),
                    },
                    {
                      label: t("passengerInformation"),
                      value: (
                        <PassengerProgress
                          label="departureOperations"
                          complete={operation.completePassengers}
                          total={operation.confirmedSeats}
                        />
                      ),
                    },
                    {
                      label: t("attendance.tab"),
                      value: (
                        <>
                          <PassengerProgress
                            label="departureOperations.attendance"
                            complete={operation.presentPassengers}
                            total={operation.confirmedSeats}
                          />

                          {startGathering && (
                            <div className="mt-2">{startGathering}</div>
                          )}
                          {gathering.isError && (
                            <p role="alert" className="mt-2 text-destructive">
                              {t("startGatheringFailed")}
                            </p>
                          )}
                        </>
                      ),
                    },
                    {
                      label: t("operator"),
                      value: (
                        <>{operation.operatorName ?? t("unassignedOperator")}</>
                      ),
                    },
                  ]}
                />
                <DepartureMeetingSection
                  reader={reader}
                  operation={operation}
                  noticeStep={noticeStep}
                  setNoticeStep={setNoticeStep}
                  canNotify={
                    access.can("departure_operation.notify") && canEditMeeting
                  }
                />
                {operation.operationStatus === "gathering" &&
                  access.can("departure_operation.confirm") && (
                    <DepartureReadiness
                      reader={reader}
                      id={id}
                      permissions={permissions}
                    />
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
              </>
            )}
            {section?.id === "passengers" && (
              <DepartureManifest
                reader={reader}
                id={id}
                locale={locale}
                departureDate={operation.departureDate}
                canUpdate={canUpdatePassengers}
                showAttendance={
                  operation.operationStatus === "gathering" ||
                  operation.operationStatus === "departed" ||
                  operation.operationStatus === "completed" ||
                  operation.presentPassengers > 0 ||
                  operation.absentPassengers > 0
                }
                canMark={
                  canManageAttendance &&
                  operation.operationStatus === "gathering"
                }
                actions={
                  (startGathering || gathering.isError) && (
                    <>
                      {startGathering}
                      {gathering.isError && (
                        <p role="alert" className="text-sm text-destructive">
                          {t("startGatheringFailed")}
                        </p>
                      )}
                    </>
                  )
                }
              />
            )}
            {section?.id === "cases" && (
              <CancellationCases
                permissions={permissions}
                reader={reader}
                departureId={id}
                canEdit={canEdit}
              />
            )}
            {section?.id === "tasks" && (
              <DepartureTasks
                completed={operation.operationStatus === "completed"}
                permissions={permissions}
                reader={reader}
                id={id}
                canEdit={access.can("departure_operation.update")}
              />
            )}
            {section?.id === "history" && (
              <DepartureOperationHistory
                permissions={permissions}
                reader={reader}
                id={id}
                locale={locale}
              />
            )}
          </>
        ) : (
          <p role="status">{t("loading")}</p>
        )}
      </DashboardSheetBody>
      {!showEditor && (
        <DashboardSheetFooter
          onClose={onClose}
          pending={gathering.isPending}
          start={
            section?.id === "passengers" && operation && !query.isError ? (
              <DepartureNotificationActions
                key={showNotificationHistory ? "history" : "crew"}
                permissions={permissions}
                reader={reader}
                id={id}
                departureCode={operation.code}
                canRetryCancellations={
                  operation.operationStatus === "cancelled" && canEdit
                }
                canNotify={access.can("departure_operation.notify")}
                canCompose={Boolean(operation.meeting) && canEditMeeting}
                canComposeMissing={canEditMeeting}
                initialHistoryOpen={showNotificationHistory}
              />
            ) : (
              showOverview &&
              operation?.canCancel &&
              canEdit && <DepartureCancellation reader={reader} id={id} />
            )
          }
        >
          {showOverview && operation && !query.isError && canEdit && (
            <Button
              disabled={gathering.isPending}
              onClick={() => {
                setNoticeStep("idle");
                onModeChange("edit");
              }}
            >
              {t("edit")}
            </Button>
          )}
        </DashboardSheetFooter>
      )}
    </DashboardSheet>
  );
}
