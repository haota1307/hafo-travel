"use client";

import { useTranslations } from "next-intl";
import { z } from "zod";

import { PageError } from "@/components/shared/page-error";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { HttpError } from "@/lib/http";
import { useAccountNames } from "@/features/users/use-account-names";
import { formatDateTime } from "@/lib/format-date-time";

import { DepartureNotificationHistoryDetailsSchema } from "../departure-notifications.schema";
import { useDepartureOperationHistory } from "../departure-operations.queries";
import { CompletionHistory } from "./departure-completion";
import { CancellationHistory } from "./departure-cancellation";
import { DepartureAttendanceHistory } from "./departure-attendance-history";
import { DepartureMeetingHistory } from "./departure-meeting-history";
import { DepartureOperatorHistory } from "./departure-operator-history";
import { DeparturePassengerHistory } from "./departure-passenger-history";

const passengerActions = new Set([
  "passenger_added",
  "passenger_edited",
  "passenger_replaced",
  "passenger_removed",
]);

export function DepartureOperationHistory({
  permissions,
  reader,
  id,
  locale,
}: {
  reader: DepartureReader;
  permissions: string[];
  id: string;
  locale: string;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const query = useDepartureOperationHistory(reader, id, locale);

  const accounts = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    query.data?.map((entry) => entry.actorUserId) ?? [],
  );

  if (query.isError) {
    return (
      <PageError
        status={
          query.error instanceof HttpError ? query.error.status : undefined
        }
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        className="min-h-44"
      />
    );
  }

  if (query.isPending) {
    return <p role="status">{t("loading")}</p>;
  }

  if (!query.data.length) {
    return <p className="py-4 text-muted-foreground">{t("historyEmpty")}</p>;
  }

  return (
    <ul className="divide-y rounded-lg border">
      {query.data.map(
        ({ id, occurredAt, actorUserId, action, detailsJson }) => (
          <li key={id} className="space-y-1 px-4 py-3">
            <p className="font-medium">
              {t.has(`historyActions.${action}`)
                ? t(`historyActions.${action}`)
                : action}
            </p>
            <p className="text-muted-foreground">
              <time dateTime={occurredAt}>{formatDateTime(occurredAt)}</time>
              {" · "}
              {actorUserId && actorUserId !== "system"
                ? t("historyStaff", { id: accounts.label(actorUserId) })
                : t("historySystem")}
            </p>
            {action === "operator_changed" && (
              <DepartureOperatorHistory detailsJson={detailsJson} />
            )}
            {action === "attendance_updated" && (
              <DepartureAttendanceHistory detailsJson={detailsJson} />
            )}
            {action === "meeting_updated" && (
              <DepartureMeetingHistory detailsJson={detailsJson} />
            )}
            {passengerActions.has(action) && (
              <DeparturePassengerHistory detailsJson={detailsJson} />
            )}
            {action.startsWith("notification_") && (
              <DepartureNotificationHistoryDetails detailsJson={detailsJson} />
            )}
            {action === "departure_completed" && (
              <CompletionHistory detailsJson={detailsJson} />
            )}
            {action === "departure_cancelled" && (
              <CancellationHistory detailsJson={detailsJson} />
            )}
            {action === "departure_reopened" && (
              <DepartureReopenHistory detailsJson={detailsJson} />
            )}
          </li>
        ),
      )}
    </ul>
  );
}

function DepartureReopenHistory({ detailsJson }: { detailsJson: string }) {
  const t = useTranslations("dashboard.departureOperations.reopening");
  let value: unknown;

  try {
    value = JSON.parse(detailsJson);
  } catch {
    return null;
  }

  const result = z.object({ reason: z.string() }).safeParse(value);

  return result.success ? (
    <p className="whitespace-pre-wrap wrap-break-word">
      <span className="font-medium">{t("reason")}</span>
      {" · "}
      {result.data.reason}
    </p>
  ) : null;
}

function DepartureNotificationHistoryDetails({
  detailsJson,
}: {
  detailsJson: string;
}) {
  const t = useTranslations("dashboard.departureOperations.notifications");
  let value: unknown;

  try {
    value = JSON.parse(detailsJson);
  } catch {
    return null;
  }

  const details = DepartureNotificationHistoryDetailsSchema.safeParse(value);

  if (!details.success) {
    return null;
  }

  const { bookingCode, kind } = details.data;

  return <p>{kind ? `${t(`kind.${kind}`)} · ${bookingCode}` : bookingCode}</p>;
}
