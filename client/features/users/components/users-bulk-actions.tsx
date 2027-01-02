"use client";

import {
  SheetDraftContext,
  useSheetDrafts,
} from "@/features/dashboard/components/dashboard-sheet";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CircleArrowUp, ShieldCheck, Trash2 } from "lucide-react";

import {
  DashboardBulkActions,
  ExportSelectedButton,
} from "@/features/dashboard/components/dashboard-bulk-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import type { Table } from "@/components/shared/data-table/table-features";
import { LabeledTooltip } from "@/components/shared/labeled-tooltip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { BulkChoiceMenu } from "@/features/dashboard/components/bulk-choice-menu";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import { getRoleName } from "@/features/roles/roles-ui";
import { selectionExport } from "@/features/dashboard/selection-export";

import { useUpdateAccountStatuses } from "../account-queries";
import { internalAccountQueries, useUpdateUsersRole } from "../users.queries";
import { accountBatchLimit, type InternalUser } from "../users.schema";
import { getUserErrorKey, getUserName, type UserAccess } from "../users-ui";
import { UserRoleForm } from "./user-forms";
import { UserDeleteDialog } from "./user-row-actions";

export function UsersBulkActions({
  table,
  actorId,
  access,
  onUsersDeleted,
}: {
  table: Table<InternalUser>;
  actorId: string;
  access: UserAccess;
  onUsersDeleted: (userIds: string[]) => void;
}) {
  const t = useTranslations("users");
  const roleLabels = useTranslations("roles");
  const common = useTranslations("dashboardCommon");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const changeRoles = useUpdateUsersRole(actorId);
  const updateStatus = useUpdateAccountStatuses(
    actorId,
    internalAccountQueries,
  );
  const [open, setOpen] = useState(false);
  const drafts = useSheetDrafts(() => setOpen(false), changeRoles.isPending);
  const [deleting, setDeleting] = useState<string[]>([]);
  const [statusChange, setStatusChange] = useState<{
    locked: boolean;
    userIds: string[];
  } | null>(null);
  const selected = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);
  const eligible = selected.filter(
    (user) => !user.accessProtected && user.userId !== actorId,
  );
  const lockable = eligible.filter((user) => user.status !== "locked");
  const unlockable = eligible.filter((user) => user.status === "locked");
  const exceedsLimit = eligible.length > accountBatchLimit;
  const limitLabel = t("bulkLimit", { count: accountBatchLimit });

  function clearSelection(userIds: string[]) {
    table.setRowSelection((previous) => {
      const next = { ...previous };

      for (const userId of userIds) {
        delete next[userId];
      }

      return next;
    });
  }

  function showError(error: unknown) {
    toast.add({ type: "error", title: t(getUserErrorKey(error)) });
  }

  function exportSelected() {
    const csv = selectionExport(
      table,
      selected,
      {
        name: t("fields.fullName"),
        email: t("fields.email"),
        role: t("fields.role"),
        status: t("fields.status"),
      },
      {
        name: getUserName,
        email: (user) => user.email,
        role: (user) => getRoleName(user.role, roleLabels, locale),
        status: (user) => t(`statuses.${user.status}`),
      },
      (user) => user.userId,
    );

    csv.download("users");
  }

  function changeRole(roleId: string) {
    const userIds = eligible
      .filter((user) => user.role.id !== roleId)
      .map((user) => user.userId);

    function complete(updatedCount: number) {
      clearSelection(userIds);
      setOpen(false);
      toast.add({
        type: "success",
        title: t("bulkRoleResult"),
        description: t("bulkRoleCounts", {
          changed: updatedCount,
          skipped: selected.length - updatedCount,
        }),
      });
    }

    if (!userIds.length) {
      complete(0);

      return;
    }

    changeRoles.mutate(
      { roleId, userIds },
      {
        onSuccess: ({ updatedCount }) => complete(updatedCount),
        onError: showError,
      },
    );
  }

  function confirmStatus() {
    if (!statusChange) {
      return;
    }

    updateStatus.mutate(statusChange, {
      onSuccess: ({ updatedCount }) => {
        clearSelection(statusChange.userIds);
        setStatusChange(null);
        toast.add({
          type: "success",
          title: t("bulkStatusUpdated", { count: updatedCount }),
        });
      },
      onError: showError,
    });
  }

  return (
    <>
      <DashboardBulkActions
        table={table}
        section="users"
        count={selected.length}
      >
        {access.assign && eligible.length > 0 && (
          <LabeledTooltip
            label={exceedsLimit ? limitLabel : t("bulkRole")}
            portalContainer={container}
          >
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              aria-label={t("bulkRole")}
              disabled={exceedsLimit}
              onClick={() => setOpen(true)}
            >
              <ShieldCheck />
            </Button>
          </LabeledTooltip>
        )}
        {access.edit && eligible.length > 0 && (
          <BulkChoiceMenu
            label={exceedsLimit ? limitLabel : common("updateStatus")}
            icon={<CircleArrowUp />}
            choices={[
              ...(lockable.length ? [{ value: "lock", label: t("lock") }] : []),
              ...(unlockable.length
                ? [{ value: "unlock", label: t("unlock") }]
                : []),
            ]}
            disabled={exceedsLimit || updateStatus.isPending}
            onSelect={(action) => {
              const locked = action === "lock";
              setStatusChange({
                locked,
                userIds: (locked ? lockable : unlockable).map(
                  (user) => user.userId,
                ),
              });
            }}
          />
        )}
        {access.delete && (
          <LabeledTooltip
            label={
              selected.length !== eligible.length
                ? t("protectedSelection")
                : exceedsLimit
                  ? limitLabel
                  : t("delete")
            }
            portalContainer={container}
          >
            <Button
              variant="destructive"
              size="icon"
              className="size-8"
              aria-label={t("delete")}
              disabled={selected.length !== eligible.length || exceedsLimit}
              onClick={() => setDeleting(eligible.map((user) => user.userId))}
            >
              <Trash2 />
            </Button>
          </LabeledTooltip>
        )}
        <ExportSelectedButton onClick={exportSelected} />
      </DashboardBulkActions>
      {container && access.assign && open && (
        <Dialog open={open} onOpenChange={drafts.onOpenChange}>
          <DialogContent portalContainer={container} showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{t("bulkRole")}</DialogTitle>
              <DialogDescription>
                {t("bulkRoleDescription", { count: eligible.length })}
              </DialogDescription>
            </DialogHeader>
            <SheetDraftContext.Provider value={drafts.context}>
              {drafts.dialog}
              <UserRoleForm
                actorId={actorId}
                pending={changeRoles.isPending}
                onSubmit={changeRole}
                onCancel={() => setOpen(false)}
              />
            </SheetDraftContext.Provider>
          </DialogContent>
        </Dialog>
      )}
      {statusChange && access.edit && (
        <ConfirmDialog
          portalContainer={container}
          title={t(statusChange.locked ? "lock" : "unlock")}
          description={t(
            statusChange.locked
              ? "bulkLockDescription"
              : "bulkUnlockDescription",
            { count: statusChange.userIds.length },
          )}
          cancelLabel={t("cancel")}
          confirmLabel={t(statusChange.locked ? "lock" : "unlock")}
          confirmVariant={statusChange.locked ? "destructive" : "default"}
          pending={updateStatus.isPending}
          onConfirm={confirmStatus}
          onCancel={() => setStatusChange(null)}
        />
      )}
      {deleting.length > 0 && access.delete && (
        <UserDeleteDialog
          actorId={actorId}
          userIds={deleting}
          onClose={() => setDeleting([])}
          onDeleted={() => {
            clearSelection(deleting);
            onUsersDeleted(deleting);
          }}
        />
      )}
    </>
  );
}
