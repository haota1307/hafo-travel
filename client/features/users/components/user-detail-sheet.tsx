"use client";

import {
  DashboardSheet,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ComponentType } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { getRoleName } from "@/features/roles/roles-ui";

import {
  useUpdateAccountProfile,
  useGetAccount,
  type AccountQueries,
} from "../account-queries";
import { useUpdateUserRole } from "../users.queries";
import type { InternalUser } from "../users.schema";
import {
  getUserErrorKey,
  type UserAccess,
  type UserEditAction,
} from "../users-ui";
import { useAvatarDraft } from "./profile-avatar";
import { ProfileSheetHeader } from "./profile-sheet-header";
import {
  UserProfileForm,
  UserRoleForm,
  type SupportStaffFieldProps,
} from "./user-forms";
import { UserStatusBadge } from "./user-status-badge";

export function UserDetailSheet({
  accounts,
  actorId,
  recordId,
  internal,
  access,
  SupportStaffField,
  editAction,
  onEdit,
  onDelete,
  onEditDone,
  onClose,
}: {
  actorId: string;
  accounts: AccountQueries;
  recordId: string;
  internal: boolean;
  access: UserAccess;
  SupportStaffField?: ComponentType<SupportStaffFieldProps>;
  editAction?: UserEditAction;
  onEditDone: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const nav = useTranslations("dashboard.nav");
  const detail = useGetAccount(actorId, recordId, accounts);
  const user = detail.isSuccess ? detail.data : undefined;

  const avatar = useAvatarDraft();
  const editing = access.edit && editAction === "editProfile";
  const editingRole =
    editAction === "changeRole" &&
    access.assign &&
    user &&
    !user.accessProtected &&
    user.userId !== actorId;
  const role = useUpdateUserRole(actorId, recordId);
  const canEditAvatar = internal && editing;
  const update = useUpdateAccountProfile(
    actorId,
    recordId,
    accounts,
    canEditAvatar ? avatar.file : undefined,
  );

  const deleteButton = user &&
    access.delete &&
    !user.accessProtected &&
    user.userId !== actorId && (
      <Button
        type="button"
        variant="destructive"
        disabled={update.isPending}
        onClick={onDelete}
      >
        {t("delete")}
      </Button>
    );

  function changeRole(roleId: string) {
    role.mutate(roleId, {
      onSuccess: () => {
        toast.add({ type: "success", title: t("roleUpdated") });
        onEditDone();
      },
      onError: (error) =>
        toast.add({ type: "error", title: t(getUserErrorKey(error)) }),
    });
  }

  function finishEdit() {
    avatar.reset();
    onEditDone();
  }

  return (
    <DashboardSheet
      onClose={onClose}
      pending={update.isPending || role.isPending}
    >
      <ProfileSheetHeader
        description={nav(internal ? "users" : "customers")}
        badge={user && <UserStatusBadge status={user.status} />}
        user={user}
        editing={editing}
        preview={avatar.preview}
        onSelect={canEditAvatar ? avatar.select : undefined}
        disabled={update.isPending}
      />
      <DashboardSheetBody>
        {detail.isLoading && <p role="status">{t("loadingDetail")}</p>}
        {detail.isError && (
          <div className="grid justify-items-start gap-2">
            <p role="alert">{t(getUserErrorKey(detail.error))}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => detail.refetch()}
            >
              {t("retry")}
            </Button>
          </div>
        )}
        {user &&
          (editing ? (
            <UserProfileForm
              footerStart={deleteButton}
              actorId={actorId}
              user={user}
              mutation={update}
              SupportStaffField={SupportStaffField}
              hasAvatarChange={
                avatar.file === null
                  ? Boolean(detail.data?.avatar)
                  : Boolean(avatar.file)
              }
              onDone={finishEdit}
            />
          ) : editingRole ? (
            <>
              <h3 className="font-semibold">{t("changeRole")}</h3>
              <UserRoleForm
                actorId={actorId}
                currentRole={user.role.id}
                pending={role.isPending}
                onSubmit={changeRole}
                onCancel={onEditDone}
              />
            </>
          ) : (
            <UserDetail user={user} />
          ))}
      </DashboardSheetBody>
      {!editing && !editingRole && (
        <DashboardSheetFooter onClose={onClose} start={deleteButton}>
          {user && access.edit && (
            <Button onClick={onEdit}>{t("editProfile")}</Button>
          )}
        </DashboardSheetFooter>
      )}
    </DashboardSheet>
  );
}

function UserDetail({ user }: { user: InternalUser }) {
  const t = useTranslations("users");
  const roleLabels = useTranslations("roles");
  const locale = useLocale();
  const format = useFormatter();
  const dateFormat = { dateStyle: "medium", timeStyle: "short" } as const;
  const fields = [
    { label: t("fields.email"), value: user.email },
    {
      label: t("fields.birthDate"),
      value: user.birthDate
        ? format.dateTime(new Date(user.birthDate + "T00:00:00Z"), {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            timeZone: "UTC",
          })
        : "—",
    },
    { label: t("fields.phoneNumber"), value: user.phoneNumber || "—" },
    { label: t("fields.address"), value: user.address || "—" },
    {
      label: t("fields.role"),
      value: getRoleName(user.role, roleLabels, locale),
    },
    {
      label: t("fields.createdAt"),
      value: format.dateTime(new Date(user.createdAt), dateFormat),
    },
    {
      label: t("fields.updatedAt"),
      value: format.dateTime(new Date(user.updatedAt), dateFormat),
    },
  ];

  return <DetailList items={fields} />;
}
