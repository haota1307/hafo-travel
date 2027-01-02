"use client";

import { useState } from "react";
import { LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  DashboardBulkActions,
  ExportSelectedButton,
} from "@/features/dashboard/components/dashboard-bulk-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { useUpdateAccountStatuses } from "@/features/users/account-queries";
import { accountBatchLimit } from "@/features/users/users.schema";
import { getUserErrorKey, getUserName } from "@/features/users/users-ui";
import { selectionExport } from "@/features/dashboard/selection-export";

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
    const csv = selectionExport(
      table,
      selected,
      {
        name: users("fields.fullName"),
        email: users("fields.email"),
        status: users("fields.status"),
        createdAt: t("registeredAt"),
      },
      {
        name: getUserName,
        email: (row) => row.email,
        status: (row) => users(`statuses.${row.status}`),
        createdAt: (row) => formatDateTime(row.createdAt),
      },
      (row) => row.userId,
    );

    csv.download("customer-accounts");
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
      <DashboardBulkActions
        table={table}
        section="users"
        count={selected.length}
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
        <ExportSelectedButton onClick={exportSelected} />
      </DashboardBulkActions>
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
