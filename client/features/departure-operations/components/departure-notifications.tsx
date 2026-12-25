"use client";
import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";

import { useId, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { DepartureReader } from "@/features/departures/departures.queries";
import { HttpError } from "@/lib/http";

import {
  useDepartureNotifications,
  usePreviewDepartureNotifications,
  useQueueDepartureNotifications,
  useRetryDepartureNotification,
} from "../departure-notifications.queries";
import type { ManualDepartureNotificationKind } from "../departure-notifications.schema";

export function DepartureNotifications({
  reader,
  id,
  canRetryCancellations,
  canNotify,
  canCompose,
  canComposeMissing,
}: {
  reader: DepartureReader;
  id: string;
  canRetryCancellations: boolean;
  canNotify: boolean;
  canCompose: boolean;
  canComposeMissing: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.notifications");

  const [kind, setKind] = useState<"manual_reminder" | "missing_passengers">();

  return (
    <div className="grid gap-4">
      {canNotify && !canCompose && (
        <p className="rounded-lg border p-4 text-muted-foreground">
          {t("unavailable")}
        </p>
      )}
      {canNotify &&
        (canCompose || canComposeMissing) &&
        (kind &&
        (kind === "manual_reminder" ? canCompose : canComposeMissing) ? (
          <DepartureNotificationForm
            reader={reader}
            id={id}
            kind={kind}
            onCancel={() => setKind(undefined)}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {canCompose && (
              <Button
                variant="outline"
                onClick={() => setKind("manual_reminder")}
              >
                {t("compose")}
              </Button>
            )}
            {canComposeMissing && (
              <Button
                variant="outline"
                onClick={() => setKind("missing_passengers")}
              >
                {t("kind.missing_passengers")}
              </Button>
            )}
          </div>
        ))}
      <DepartureNotificationHistory
        reader={reader}
        id={id}
        canRetryCancellations={canRetryCancellations}
        canRetry={canNotify && (canCompose || canComposeMissing)}
      />
    </div>
  );
}

export function DepartureNotificationForm({
  reader,
  id,
  kind,
  onCancel,
}: {
  reader: DepartureReader;
  id: string;
  kind: ManualDepartureNotificationKind;
  onCancel: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations.notifications");
  const actions = useTranslations("dashboard.departureOperations");
  const nav = useTranslations("dashboard.nav");
  const noteId = useId();
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const requestId = useRef<string | null>(null);
  const preview = usePreviewDepartureNotifications(id);
  const queue = useQueueDepartureNotifications(reader, id);
  const items = preview.data ?? [];
  const selections = items.filter(({ bookingId }) => selected.has(bookingId));
  const ready = selections.filter(({ state }) => state === "ready").length;
  const missing = selections.filter(
    ({ state }) => state === "missing_email",
  ).length;
  const duplicates = selections.length - ready - missing;
  const busy = preview.isPending || queue.isPending;
  const selectionLimit = selections.length > 1000;
  const previewChanged =
    queue.error instanceof HttpError &&
    [
      "DEPARTURE_NOTIFICATION_PREVIEW_CHANGED",
      "DEPARTURE_NOTIFICATION_UNAVAILABLE",
    ].includes(queue.error.message);

  function changeSelection(bookingId: string, checked: boolean) {
    requestId.current = null;
    queue.reset();
    setSelected((previous) => {
      const next = new Set(previous);

      if (checked) {
        next.add(bookingId);
      } else {
        next.delete(bookingId);
      }

      return next;
    });
  }

  return (
    <DashboardSheet onClose={onCancel} pending={busy}>
      <DashboardSheetHeader
        description={nav("departure-operations")}
        title={t(kind === "manual_reminder" ? "compose" : `kind.${kind}`)}
      />
      <DashboardSheetBody>
        <Field>
          <FieldLabel htmlFor={noteId}>{t("note")}</FieldLabel>
          <Textarea
            id={noteId}
            maxLength={1000}
            value={note}
            disabled={busy}
            onChange={(event) => {
              requestId.current = null;
              setNote(event.target.value);
              preview.reset();
              queue.reset();
            }}
          />
        </Field>
        <div>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              requestId.current = null;
              queue.reset();
              preview.mutate(
                { kind, note },
                {
                  onSuccess: (rows) =>
                    setSelected(
                      new Set(rows.map(({ bookingId }) => bookingId)),
                    ),
                },
              );
            }}
          >
            {t(preview.isPending ? "loadingPreview" : "preview")}
          </Button>
        </div>
        {preview.isError && (
          <p className="text-destructive" role="alert">
            {t("previewError")}
          </p>
        )}
        {preview.isSuccess && !items.length && (
          <p className="text-muted-foreground">{t("noBookings")}</p>
        )}
        {preview.isSuccess && items.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2">
                <Checkbox
                  disabled={busy}
                  checked={selections.length === items.length}
                  indeterminate={
                    selections.length > 0 && selections.length < items.length
                  }
                  onCheckedChange={(checked) => {
                    requestId.current = null;
                    queue.reset();
                    setSelected(
                      new Set(
                        checked ? items.map(({ bookingId }) => bookingId) : [],
                      ),
                    );
                  }}
                />
                {t("selectAll")}
              </label>
              <p aria-live="polite" className="text-sm text-muted-foreground">
                {t("counts", { ready, missing, duplicates })}
              </p>
            </div>
            <ul className="max-h-96 divide-y overflow-auto rounded-lg border">
              {items.map((item) => (
                <li key={item.bookingId} className="grid gap-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex min-w-0 items-center gap-2">
                      <Checkbox
                        checked={selected.has(item.bookingId)}
                        disabled={busy}
                        onCheckedChange={(checked) =>
                          changeSelection(item.bookingId, checked)
                        }
                      />
                      <span>
                        {item.bookingCode} · {item.contactName}
                      </span>
                    </label>
                    <Badge variant="outline">
                      {t(`previewState.${item.state}`)}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground wrap-break-word">
                    {item.recipient ||
                      (item.contactPhone
                        ? t("call", { phone: item.contactPhone })
                        : t("callWithoutNumber"))}
                  </p>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">
                      {t("previewMessage")}
                    </summary>
                    <p className="mt-2 font-medium">{item.subject}</p>
                    <p className="mt-2 whitespace-pre-wrap wrap-break-word">
                      {item.text}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
            {selectionLimit && (
              <p className="text-destructive" role="alert">
                {t("selectionLimit")}
              </p>
            )}
          </>
        )}
        {queue.isSuccess && (
          <p role="status">{t("queued", { count: queue.data.queued })}</p>
        )}
        {queue.isError && (
          <p role="alert" className="text-destructive">
            {t(previewChanged ? "previewChanged" : "sendError")}
          </p>
        )}
      </DashboardSheetBody>
      <DashboardSheetFooter>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          {actions("cancelEdit")}
        </Button>
        {preview.isSuccess && items.length > 0 && (
          <Button
            disabled={busy || !ready || selectionLimit || previewChanged}
            onClick={() => {
              requestId.current ??= crypto.randomUUID();
              queue.mutate(
                {
                  requestId: requestId.current,
                  kind,
                  note,
                  selections: selections.map(({ bookingId, previewKey }) => ({
                    bookingId,
                    previewKey,
                  })),
                },
                {
                  onSuccess: () => {
                    requestId.current = null;
                    setNote("");
                    setSelected(new Set());
                    preview.reset();
                  },
                },
              );
            }}
          >
            {t(queue.isPending ? "queuing" : "send")}
          </Button>
        )}
      </DashboardSheetFooter>
    </DashboardSheet>
  );
}

function DepartureNotificationHistory({
  reader,
  id,
  canRetryCancellations,
  canRetry,
}: {
  reader: DepartureReader;
  id: string;
  canRetryCancellations: boolean;
  canRetry: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const format = useFormatter();
  const history = useDepartureNotifications(reader, id);
  const retry = useRetryDepartureNotification(reader, id);
  const requestIds = useRef(new Map<string, string>());
  const retryConflict =
    retry.error instanceof HttpError && retry.error.status === 409;

  return (
    <section className="grid gap-4 rounded-lg border p-4">
      <h2 className="font-semibold">{t("notifications.history")}</h2>
      {canRetryCancellations &&
        history.data?.some(
          (item) => item.kind === "departure_cancelled" && item.canRetry,
        ) && (
          <Button
            variant="outline"
            disabled={retry.isPending}
            onClick={() => {
              const requestId =
                requestIds.current.get("cancellations") ?? crypto.randomUUID();
              requestIds.current.set("cancellations", requestId);
              retry.mutate(
                { requestId },
                {
                  onSuccess: () => requestIds.current.delete("cancellations"),
                  onError: () => void history.refetch(),
                },
              );
            }}
          >
            {t("notifications.retryCancellations")}
          </Button>
        )}
      {history.isPending && <p role="status">{t("loading")}</p>}
      {history.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-destructive">
            {t("notifications.historyError")}
          </p>
          <Button
            variant="outline"
            disabled={history.isFetching}
            onClick={() => void history.refetch()}
          >
            {t("notifications.reload")}
          </Button>
        </div>
      )}
      {history.data?.length === 0 && (
        <p className="text-muted-foreground">
          {t("notifications.emptyHistory")}
        </p>
      )}
      {!!history.data?.length && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("notifications.bookingCode")}</TableHead>
              <TableHead>{t("notifications.kindLabel")}</TableHead>
              <TableHead>{t("notifications.recipient")}</TableHead>
              <TableHead>{t("notifications.actor")}</TableHead>
              <TableHead>{t("notifications.requestedAt")}</TableHead>
              <TableHead>{t("notifications.completedAt")}</TableHead>
              <TableHead>{t("status")}</TableHead>
              {canRetry && (
                <TableHead>
                  <span className="sr-only">{t("notifications.retry")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.data.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.bookingCode}</TableCell>
                <TableCell>{t(`notifications.kind.${item.kind}`)}</TableCell>
                <TableCell>
                  {item.recipient ||
                    (item.status === "failed"
                      ? t("notifications.noAddress")
                      : "—")}
                </TableCell>
                <TableCell>
                  {item.actorUserId
                    ? t("historyStaff", { id: item.actorUserId })
                    : t("historySystem")}
                </TableCell>
                {[item.requestedAt, item.completedAt].map((value, index) => (
                  <TableCell key={index}>
                    {value ? (
                      <time dateTime={value}>
                        {format.dateTime(new Date(value), {
                          dateStyle: "short",
                          timeStyle: "short",
                          timeZone: "Asia/Ho_Chi_Minh",
                        })}
                      </time>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                ))}
                <TableCell>
                  <Badge
                    variant={
                      item.status === "failed" ? "destructive" : "outline"
                    }
                  >
                    {t(`notifications.status.${item.status}`)}
                    {item.kind === "departure_cancelled" &&
                      item.status === "failed" &&
                      " · " + t("notifications.directContact")}
                  </Badge>
                </TableCell>
                {canRetry && (
                  <TableCell>
                    {item.canRetry && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={retry.isPending}
                        onClick={() => {
                          const requestId =
                            requestIds.current.get(item.id) ??
                            crypto.randomUUID();
                          requestIds.current.set(item.id, requestId);
                          retry.mutate(
                            { notificationId: item.id, requestId },
                            {
                              onSuccess: () =>
                                requestIds.current.delete(item.id),
                              onError: () => void history.refetch(),
                            },
                          );
                        }}
                      >
                        {t("notifications.retry")}
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {retry.isError && (
        <p className="text-destructive" role="alert">
          {t(
            retryConflict
              ? "notifications.retryChanged"
              : "notifications.retryError",
          )}
        </p>
      )}
    </section>
  );
}
