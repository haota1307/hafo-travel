"use client";

import { useState } from "react";
import { Download, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableBulkActions } from "@/components/shared/data-table/bulk-actions";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useUpdateAccountStatuses } from "@/features/users/account-queries";
import { accountBatchLimit } from "@/features/users/users.schema";
import { getUserErrorKey, getUserName } from "@/features/users/users-ui";
import { downloadCsv } from "@/lib/download-csv";

import type { CustomerAccount } from "../customers.schema";
import { formatDateTime } from "@/lib/format-date-time";
import { customerAccountQueries } from "../customers.queries";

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
  const mutation = useUpdateAccountStatuses(actorId, customerAccountQueries);
  const [confirmation, setConfirmation] = useState<{
    locked: boolean;
    targets: CustomerAccount[];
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
        value: (row: CustomerAccount) => formatDateTime(row.createdAt),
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
        onSuccess: ({ updatedCount }) => {
          const title = t(locked ? "lockSelected" : "unlockSelected");
          table.setRowSelection((previous) => {
            const next = { ...previous };

            for (const row of targets) {
              delete next[row.userId];
            }

            return next;
          });
          setConfirmation(null);
          toast.add({
            type: "success",
            title,
            description: users("bulkStatusUpdated", { count: updatedCount }),
          });
        },
        onError: (error) => {
          toast.add({ type: "error", title: users(getUserErrorKey(error)) });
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
              label={
                targets.length > accountBatchLimit
                  ? users("bulkLimit", { count: accountBatchLimit })
                  : label
              }
              portalContainer={container}
            >
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label={label}
                disabled={
                  !targets.length ||
                  targets.length > accountBatchLimit ||
                  mutation.isPending
                }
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
    </>
  );
}
