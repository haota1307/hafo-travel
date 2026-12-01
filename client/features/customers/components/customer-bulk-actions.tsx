"use client";

import { useState } from "react";
import { Download, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useUpdateCustomerStatuses } from "../customers.queries";
import { getUserErrorKey, getUserName } from "@/features/users/users-ui";
import { downloadCsv } from "@/lib/download-csv";

import type { CustomerAccount } from "../customers.schema";
import { formatRegistrationTime } from "../registration-time";

export function CustomerBulkActions({
  table,
  selected,
  actorId,
  canEdit,
}: {
  table: Table<CustomerAccount>;
  selected: CustomerAccount[];
  actorId: string;
  canEdit: boolean;
}) {
  const t = useTranslations("customers");
  const users = useTranslations("users");
  const dashboard = useTranslations("dashboard");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const mutation = useUpdateCustomerStatuses(actorId);
  const [confirmation, setConfirmation] = useState<{
    locked: boolean;
    targets: CustomerAccount[];
  } | null>(null);
  const [result, setResult] = useState<{
    title: string;
    summary: string;
    failures: { id: string; name: string; message: string }[];
  } | null>(null);
  const eligible = selected.filter((row) => row.userId !== actorId);
  const lockable = eligible.filter((row) => row.status !== "locked");
  const unlockable = eligible.filter((row) => row.status === "locked");

  function exportSelected() {
    const fields = [
      {
        id: "name",
        label: users("fields.name"),
        value: (row: CustomerAccount) => getUserName(row, locale),
      },
      {
        id: "email",
        label: users("fields.email"),
        value: (row: CustomerAccount) => row.email,
      },
      {
        id: "status",
        label: users("fields.status"),
        value: (row: CustomerAccount) => users(`statuses.${row.status}`),
      },
      {
        id: "createdAt",
        label: t("registeredAt"),
        value: (row: CustomerAccount) => formatRegistrationTime(row.createdAt),
      },
    ].filter((field) => table.getColumn(field.id)?.getIsVisible());

    downloadCsv("customer-accounts", [
      ["ID", ...fields.map((field) => field.label)],
      ...selected.map((row) => [
        row.userId,
        ...fields.map((field) => field.value(row)),
      ]),
    ]);
    table.resetRowSelection();
  }

  function confirm() {
    if (!confirmation || !canEdit || mutation.isPending) {
      return;
    }

    const { locked, targets } = confirmation;
    mutation.mutate(
      { locked, userIds: targets.map((row) => row.userId) },
      {
        onSuccess: ({ updated, failures }) => {
          const title = t(locked ? "lockSelected" : "unlockSelected");
          const summary = t("statusResult", {
            changed: updated.length,
            failed: failures.size,
          });
          table.setRowSelection((previous) => {
            const next = { ...previous };

            for (const row of updated) {
              delete next[row.userId];
            }

            return next;
          });
          setConfirmation(null);

          if (failures.size) {
            setResult({
              title,
              summary,
              failures: targets
                .filter((row) => failures.has(row.userId))
                .map((row) => ({
                  id: row.userId,
                  name: getUserName(row, locale),
                  message: users(getUserErrorKey(failures.get(row.userId))),
                })),
            });
          } else {
            toast.add({ type: "success", title, description: summary });
          }
        },
        onError: (error) => {
          toast.add({ type: "error", title: users(getUserErrorKey(error)) });
          setConfirmation(null);
        },
      },
    );
  }

  return (
    <>
      <DataTableBulkActions
        count={selected.length}
        container={container}
        entity={dashboard("bulkEntity", {
          section: "users",
          count: selected.length,
        })}
        onClear={() => table.resetRowSelection()}
      >
        {canEdit &&
          [
            {
              label: t("lockSelected"),
              Icon: LockKeyhole,
              locked: true,
              targets: lockable,
            },
            {
              label: t("unlockSelected"),
              Icon: LockKeyholeOpen,
              locked: false,
              targets: unlockable,
            },
          ].map(({ label, Icon, locked, targets }) => (
            <LabeledTooltip
              key={label}
              label={label}
              portalContainer={container}
            >
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label={label}
                disabled={!targets.length || mutation.isPending}
                onClick={() => setConfirmation({ locked, targets })}
              >
                <Icon />
              </Button>
            </LabeledTooltip>
          ))}
        <LabeledTooltip
          label={dashboard("exportSelected")}
          portalContainer={container}
        >
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label={dashboard("exportSelected")}
            onClick={exportSelected}
          >
            <Download />
          </Button>
        </LabeledTooltip>
      </DataTableBulkActions>
      {confirmation && canEdit && (
        <ConfirmDialog
          portalContainer={container}
          title={t(confirmation.locked ? "lockSelected" : "unlockSelected")}
          description={t(
            confirmation.locked ? "confirmLock" : "confirmUnlock",
            { count: confirmation.targets.length },
          )}
          cancelLabel={users("cancel")}
          confirmLabel={users(confirmation.locked ? "lock" : "unlock")}
          confirmVariant={confirmation.locked ? "destructive" : "default"}
          pending={mutation.isPending}
          onConfirm={confirm}
          onCancel={() => setConfirmation(null)}
        />
      )}
      {result && container && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setResult(null);
            }
          }}
        >
          <DialogContent portalContainer={container}>
            <DialogHeader>
              <DialogTitle>{result.title}</DialogTitle>
              <DialogDescription>{result.summary}</DialogDescription>
            </DialogHeader>
            <ul className="max-h-60 space-y-2 overflow-y-auto">
              {result.failures.map((failure) => (
                <li key={failure.id}>
                  <strong className="block font-medium">{failure.name}</strong>
                  <p className="text-muted-foreground">{failure.message}</p>
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button onClick={() => setResult(null)}>{users("close")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
