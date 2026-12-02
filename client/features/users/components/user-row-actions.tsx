"use client";

import { useLocale, useTranslations } from "next-intl";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableRowActionsMenu } from "@/components/shared/data-table/row-actions-menu";
import { toast } from "@/components/ui/toast";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";

import {
  getUserErrorKey,
  getUserName,
  type UserAccess,
  type UserAction,
} from "../users-ui";
import {
  useUpdateAccountStatus,
  type AccountQueries,
} from "../account-queries";
import type { AccountRow } from "../users.schema";
import { useDeleteUsers } from "../users.queries";

export type UserActionProps = {
  actorId: string;
  access: UserAccess;
  resendingInvitation: boolean;
  onAction: (action: UserAction, user: AccountRow) => void;
};

export function UserActionsMenu({
  actorId,
  user,
  access,
  resendingInvitation,
  onAction,
}: UserActionProps & { user: AccountRow }) {
  const t = useTranslations("users");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const protectedAccess = user.accessProtected || user.userId === actorId;
  const actions: UserAction[] = ["viewDetails"];

  if (access.edit) {
    actions.push("editProfile");
  }
  if (access.assign && !protectedAccess) {
    actions.push("changeRole");
  }
  if (access.edit && !protectedAccess) {
    actions.push(user.status === "locked" ? "unlock" : "lock");
  }
  if (access.resend && user.status === "pending") {
    actions.push("resendInvitation");
  }
  if (access.delete && !protectedAccess) {
    actions.push("delete");
  }

  return (
    <DataTableRowActionsMenu
      container={container}
      label={t("actionsFor", { name: getUserName(user, locale) })}
      actions={actions.map((action) => ({
        id: action,
        label: t(action),
        destructive: action === "lock" || action === "delete",
        disabled: action === "resendInvitation" && resendingInvitation,
      }))}
      onAction={(action) => onAction(action, user)}
    />
  );
}

export function UserDeleteDialog({
  actorId,
  userIds,
  onClose,
  onDeleted,
}: {
  actorId: string;
  userIds: string[];
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("users");
  const { container } = useDashboardLayout();
  const mutation = useDeleteUsers(actorId);

  function confirm() {
    mutation.mutate(userIds, {
      onSuccess: ({ updatedCount }) => {
        toast.add({
          type: "success",
          title: t("deleted", { count: updatedCount }),
        });
        onDeleted();
        onClose();
      },
      onError: (error) =>
        toast.add({ type: "error", title: t(getUserErrorKey(error)) }),
    });
  }

  return (
    <ConfirmDialog
      portalContainer={container}
      title={t("delete")}
      description={t("deleteDescription", { count: userIds.length })}
      cancelLabel={t("cancel")}
      confirmLabel={t("delete")}
      confirmVariant="destructive"
      pending={mutation.isPending}
      onConfirm={confirm}
      onCancel={onClose}
    />
  );
}

export function UserStatusDialog({
  accounts,
  actorId,
  user,
  action,
  onClose,
}: {
  actorId: string;
  user: AccountRow;
  accounts: AccountQueries;
  action: "lock" | "unlock";
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const locale = useLocale();
  const { container } = useDashboardLayout();
  const mutation = useUpdateAccountStatus(actorId, user.userId, accounts);
  const locking = action === "lock";

  function confirm() {
    mutation.mutate(locking, {
      onSuccess: () => {
        toast.add({
          type: "success",
          title: t(locking ? "locked" : "unlocked"),
        });
        onClose();
      },
      onError: (error) =>
        toast.add({ type: "error", title: t(getUserErrorKey(error)) }),
    });
  }

  return (
    <ConfirmDialog
      portalContainer={container}
      title={t(action)}
      description={t(locking ? "lockDescription" : "unlockDescription", {
        name: getUserName(user, locale),
      })}
      cancelLabel={t("cancel")}
      confirmLabel={t(action)}
      confirmVariant={locking ? "destructive" : "default"}
      pending={mutation.isPending}
      onCancel={onClose}
      onConfirm={confirm}
    />
  );
}
