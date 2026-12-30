"use client";

import {
  SheetCancelButton,
  SheetDraft,
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
} from "@/features/dashboard/components/dashboard-sheet";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
import { useAccountNames } from "@/features/users/use-account-names";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { formatDateTime } from "@/lib/format-date-time";

import {
  useDepartureNotifications,
  usePreviewDepartureNotifications,
  useQueueDepartureNotifications,
  useRetryDepartureNotification,
} from "../departure-notifications.queries";
import type { ManualDepartureNotificationKind } from "../departure-notifications.schema";

export function DepartureNotificationActions({
  permissions,
  reader,
  id,
  departureCode,
  canRetryCancellations,
  canNotify,
  canCompose,
  canComposeMissing,
  initialHistoryOpen,
}: {
  reader: DepartureReader;
  permissions: string[];
  id: string;
  departureCode: string;
  canRetryCancellations: boolean;
  canNotify: boolean;
  canCompose: boolean;
  canComposeMissing: boolean;
  initialHistoryOpen?: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations.notifications");
  const nav = useTranslations("dashboard.nav");
  const { container } = useDashboardLayout();
  const [active, setActive] = useState<
    "manual_reminder" | "missing_passengers" | "history" | undefined
  >(initialHistoryOpen ? "history" : undefined);
  const kind = active === "history" ? undefined : active;
  const showComposer =
    canNotify &&
    kind &&
    (kind === "manual_reminder" ? canCompose : canComposeMissing);

  return (
    <>
      {canNotify && (canCompose || canComposeMissing) && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger render={<Button variant="secondary" />}>
            {t("sendNotification")}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            className="w-max"
            portalContainer={container}
          >
            {canCompose && (
              <DropdownMenuItem onClick={() => setActive("manual_reminder")}>
                {t("compose")}
              </DropdownMenuItem>
            )}
            {canComposeMissing && (
              <DropdownMenuItem onClick={() => setActive("missing_passengers")}>
                {t("kind.missing_passengers")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button variant="ghost" onClick={() => setActive("history")}>
        {t("history")}
      </Button>
      {showComposer && (
        <DepartureNotificationForm
          reader={reader}
          id={id}
          departureCode={departureCode}
          kind={kind}
          onCancel={() => setActive(undefined)}
        />
      )}
      {active === "history" && (
        <DashboardSheet wide onClose={() => setActive(undefined)}>
          <DashboardSheetHeader
            description={nav("departure-operations")}
            title={t("history")}
          />
          <DashboardSheetBody>
            <DepartureNotificationHistory
              permissions={permissions}
              reader={reader}
              id={id}
              canRetryCancellations={canRetryCancellations}
              canRetry={canNotify && (canCompose || canComposeMissing)}
            />
          </DashboardSheetBody>
          <DashboardSheetFooter onClose={() => setActive(undefined)} />
        </DashboardSheet>
      )}
    </>
  );
}

export function DepartureNotificationForm({
  reader,
  id,
  departureCode,
  kind,
  onCancel,
}: {
  reader: DepartureReader;
  id: string;
  departureCode: string;
  kind: ManualDepartureNotificationKind;
  onCancel: () => void;
}) {
  const t = useTranslations("dashboard.departureOperations.notifications");
  const actions = useTranslations("dashboard.departureOperations");
  const nav = useTranslations("dashboard.nav");
  const editorId = useId();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingBookingId, setEditingBookingId] = useState<string>();
  const [drafts, setDrafts] = useState<
    Record<string, { subject?: string; text?: string }>
  >({});
  const requestId = useRef<string | null>(null);
  const preview = usePreviewDepartureNotifications(reader, id, {
    kind,
    note: "",
  });
  const queue = useQueueDepartureNotifications(reader, id);
  const items = preview.data ?? [];
  const available = items.filter(
    ({ bookingId, state }) =>
      state === "ready" ||
      (state === "duplicate" && Boolean(drafts[bookingId])),
  );
  const selections = available.filter(({ bookingId }) =>
    selected.has(bookingId),
  );
  const canSelectAll = kind !== "missing_passengers" && available.length > 1;
  const activeEmail =
    items.find(({ bookingId }) => bookingId === editingBookingId) ??
    selections[0] ??
    available[0] ??
    items[0];
  const updatingPreview = preview.isPending || preview.isFetching;
  const selectionLimit = selections.length > 1000;
  const invalidSelection = selections.some(({ bookingId }) =>
    Object.values(drafts[bookingId] ?? {}).some((value) => !value.trim()),
  );
  const previewChanged =
    queue.error instanceof HttpError &&
    [
      "DEPARTURE_NOTIFICATION_PREVIEW_CHANGED",
      "DEPARTURE_NOTIFICATION_UNAVAILABLE",
    ].includes(queue.error.message);

  function changeSelection(bookingId: string, checked: boolean) {
    requestId.current = null;
    queue.reset();

    if (checked) {
      setEditingBookingId(bookingId);
    }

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

  function updateDraft(field: "subject" | "text", value: string) {
    if (!activeEmail) {
      return;
    }

    requestId.current = null;
    queue.reset();
    setDrafts((previous) => {
      const next = { ...previous };
      const draft = { ...next[activeEmail.bookingId] };

      if (value.trim() === activeEmail[field].trim()) {
        delete draft[field];
      } else {
        draft[field] = value;
      }

      if (Object.keys(draft).length) {
        next[activeEmail.bookingId] = draft;
      } else {
        delete next[activeEmail.bookingId];
      }

      return next;
    });
  }

  function resetDraft(bookingId: string) {
    requestId.current = null;
    queue.reset();
    setDrafts((previous) => {
      const next = { ...previous };
      delete next[bookingId];

      return next;
    });
  }

  function refreshPreview() {
    requestId.current = null;
    queue.reset();
    void preview.refetch();
  }

  function send() {
    if (
      queue.isPending ||
      !preview.isSuccess ||
      updatingPreview ||
      previewChanged ||
      invalidSelection ||
      !selections.length ||
      selectionLimit
    ) {
      return;
    }

    requestId.current ??= crypto.randomUUID();
    queue.mutate(
      {
        requestId: requestId.current,
        kind,
        note: "",
        selections: selections.map(({ bookingId, previewKey }) => ({
          bookingId,
          previewKey,
          ...drafts[bookingId],
        })),
      },
      {
        onSuccess: () => {
          requestId.current = null;
          setSelected(new Set());
          setDrafts((previous) => {
            const next = { ...previous };

            for (const { bookingId } of selections) {
              delete next[bookingId];
            }

            return next;
          });
          void preview.refetch();
        },
      },
    );
  }

  return (
    <DashboardSheet wide onClose={onCancel} pending={queue.isPending}>
      <SheetDraft dirty={selected.size > 0 || Object.keys(drafts).length > 0} />
      <DashboardSheetHeader
        description={nav("departure-operations")}
        title={t(`composeTitles.${kind}`, { code: departureCode })}
      />
      <DashboardSheetBody>
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)]">
          <section className="min-w-0 rounded-lg border">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <h3 className="font-semibold">{t("recipient")}</h3>
              {canSelectAll && (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    disabled={queue.isPending}
                    checked={selections.length === available.length}
                    indeterminate={
                      selections.length > 0 &&
                      selections.length < available.length
                    }
                    onCheckedChange={(checked) => {
                      requestId.current = null;
                      queue.reset();
                      setSelected(
                        new Set(
                          checked
                            ? available.map(({ bookingId }) => bookingId)
                            : [],
                        ),
                      );
                    }}
                  />
                  {t("selectAll")}
                </label>
              )}
            </div>
            {items.length > 0 ? (
              <ul className="max-h-64 divide-y overflow-y-auto border-t">
                {items.map((item) => {
                  const canSend =
                    item.state === "ready" ||
                    (item.state === "duplicate" &&
                      Boolean(drafts[item.bookingId]));

                  return (
                    <li
                      key={item.bookingId}
                      className="flex items-start gap-2 p-3"
                    >
                      <label className="flex min-w-0 flex-1 items-start gap-2">
                        <Checkbox
                          className="mt-0.5"
                          checked={canSend && selected.has(item.bookingId)}
                          disabled={queue.isPending || !canSend}
                          onCheckedChange={(checked) =>
                            changeSelection(item.bookingId, checked)
                          }
                        />
                        <span className="grid min-w-0 gap-1 wrap-anywhere">
                          <span className="font-medium">
                            <span className="whitespace-nowrap">
                              {item.bookingCode}
                            </span>{" "}
                            {item.contactName}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.recipient ||
                              (item.contactPhone
                                ? t("call", { phone: item.contactPhone })
                                : t("callWithoutNumber"))}
                          </span>
                          {(!canSend || drafts[item.bookingId]) && (
                            <Badge
                              variant="outline"
                              className="h-auto max-w-full whitespace-normal"
                            >
                              {drafts[item.bookingId] && canSend
                                ? t("edited")
                                : t("previewState." + item.state)}
                            </Badge>
                          )}
                        </span>
                      </label>
                      {items.length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="aria-pressed:bg-muted"
                          aria-label={t("editBooking", {
                            code: item.bookingCode,
                          })}
                          aria-pressed={
                            activeEmail?.bookingId === item.bookingId
                          }
                          onClick={() => setEditingBookingId(item.bookingId)}
                        >
                          {t("editEmail")}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="border-t px-3 py-2.5 text-sm text-muted-foreground">
                {updatingPreview
                  ? t("loadingRecipients")
                  : preview.isError
                    ? t("recipientsUnavailable")
                    : t(
                        kind === "missing_passengers"
                          ? "noMissingBookings"
                          : "noBookings",
                      )}
              </p>
            )}
          </section>
          <section
            aria-busy={updatingPreview}
            className="min-w-0 rounded-lg border"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
              <h3 className="font-semibold">{t("emailContent")}</h3>
              {activeEmail && drafts[activeEmail.bookingId] && (
                <SheetCancelButton
                  variant="ghost"
                  size="sm"
                  disabled={queue.isPending}
                  onClick={() => resetDraft(activeEmail.bookingId)}
                >
                  {t("resetEmail")}
                </SheetCancelButton>
              )}
            </div>
            {preview.isError ? (
              <div className="grid gap-3 p-4">
                <p className="text-destructive" role="alert">
                  {t("previewError")}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={refreshPreview}
                >
                  {t("retryPreview")}
                </Button>
              </div>
            ) : activeEmail ? (
              <div className="grid min-w-0 gap-4 p-4">
                <Field>
                  <FieldLabel htmlFor={editorId + "-subject"}>
                    {t("emailSubject")}
                  </FieldLabel>
                  <Input
                    id={editorId + "-subject"}
                    value={
                      drafts[activeEmail.bookingId]?.subject ??
                      activeEmail.subject
                    }
                    maxLength={250}
                    disabled={queue.isPending}
                    onChange={(event) =>
                      updateDraft("subject", event.target.value)
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={editorId + "-text"}>
                    {t("emailBody")}
                  </FieldLabel>
                  <Textarea
                    key={activeEmail.bookingId}
                    id={editorId + "-text"}
                    className="min-h-64 resize-y"
                    rows={12}
                    value={
                      drafts[activeEmail.bookingId]?.text ?? activeEmail.text
                    }
                    maxLength={12000}
                    disabled={queue.isPending}
                    onChange={(event) =>
                      updateDraft("text", event.target.value)
                    }
                  />
                </Field>
              </div>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">
                {t(updatingPreview ? "loadingPreview" : "noPreview")}
              </p>
            )}
          </section>
        </div>
      </DashboardSheetBody>
      <DashboardSheetFooter
        start={
          selectionLimit ||
          invalidSelection ||
          queue.isError ||
          queue.isSuccess ||
          items.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {selectionLimit ? (
                <p role="alert" className="text-destructive">
                  {t("selectionLimit")}
                </p>
              ) : invalidSelection ? (
                <p role="alert" className="text-destructive">
                  {t("invalidEmail")}
                </p>
              ) : queue.isError ? (
                <>
                  <p role="alert" className="text-destructive">
                    {t(previewChanged ? "previewChanged" : "sendError")}
                  </p>
                  {previewChanged && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={updatingPreview}
                      onClick={refreshPreview}
                    >
                      {t("retryPreview")}
                    </Button>
                  )}
                </>
              ) : queue.isSuccess ? (
                <p role="status">{t("queued", { count: queue.data.queued })}</p>
              ) : (
                <p role="status" className="text-muted-foreground">
                  {t("selectedBookings", { count: selections.length })}
                </p>
              )}
            </div>
          ) : undefined
        }
      >
        <SheetCancelButton
          type="button"
          variant="outline"
          disabled={queue.isPending}
          onClick={onCancel}
        >
          {actions("cancelEdit")}
        </SheetCancelButton>
        <Button
          type="button"
          disabled={
            queue.isPending ||
            !preview.isSuccess ||
            updatingPreview ||
            previewChanged ||
            invalidSelection ||
            !selections.length ||
            selectionLimit
          }
          onClick={send}
        >
          {queue.isPending
            ? t("queuing")
            : t("send", { count: selections.length })}
        </Button>
      </DashboardSheetFooter>
    </DashboardSheet>
  );
}

function DepartureNotificationHistory({
  permissions,
  reader,
  id,
  canRetryCancellations,
  canRetry,
}: {
  reader: DepartureReader;
  permissions: string[];
  id: string;
  canRetryCancellations: boolean;
  canRetry: boolean;
}) {
  const t = useTranslations("dashboard.departureOperations");
  const history = useDepartureNotifications(reader, id);
  const accounts = useAccountNames(
    reader.actorId,
    undefined,
    permissions,
    history.data?.map((entry) => entry.actorUserId) ?? [],
  );
  const retry = useRetryDepartureNotification(reader, id);
  const requestIds = useRef(new Map<string, string>());
  const retryConflict =
    retry.error instanceof HttpError && retry.error.status === 409;

  return (
    <section className="grid gap-4 rounded-lg border p-4">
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
                <TableCell>{item.recipient}</TableCell>
                <TableCell>
                  {item.actorUserId === "system"
                    ? t("historySystem")
                    : item.actorUserId && accounts.names.get(item.actorUserId)}
                </TableCell>
                {[item.requestedAt, item.completedAt].map((value, index) => (
                  <TableCell key={index}>
                    {value && (
                      <time dateTime={value}>{formatDateTime(value)}</time>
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
