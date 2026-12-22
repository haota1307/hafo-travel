"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ComponentType } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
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
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const detail = useGetAccount(actorId, recordId, accounts);
  const user = detail.isSuccess ? detail.data : undefined;

  const avatar = useAvatarDraft();
  const canEditAvatar = internal && access.edit && editAction !== "changeRole";
  const editing =
    access.edit &&
    (editAction === "editProfile" ||
      (canEditAvatar && avatar.file !== undefined));
  const update = useUpdateAccountProfile(
    actorId,
    recordId,
    accounts,
    canEditAvatar ? avatar.file : undefined,
  );

  function finishEdit() {
    avatar.reset();
    onEditDone();
  }

  return (
    <DashboardSheet onClose={onClose} pending={update.isPending}>
      <ProfileSheetHeader
        user={user}
        editing={editing}
        preview={avatar.preview}
        onSelect={canEditAvatar ? avatar.select : undefined}
        disabled={update.isPending}
      />
      <div className="grid gap-5 px-5 pb-6">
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
          ) : (
            <UserDetail
              user={user}
              actorId={actorId}
              access={access}
              editAction={editAction}
              onEditDone={onEditDone}
            />
          ))}
      </div>
    </DashboardSheet>
  );
}

function UserDetail({
  user,
  actorId,
  access,
  editAction,
  onEditDone,
}: {
  user: InternalUser;
  actorId: string;
  access: UserAccess;
  editAction?: UserEditAction;
  onEditDone: () => void;
}) {
  const t = useTranslations("users");
  const roleLabels = useTranslations("roles");
  const locale = useLocale();
  const format = useFormatter();
  const role = useUpdateUserRole(actorId, user.userId);
  const protectedAccess = user.accessProtected || user.userId === actorId;
  const editingRole =
    editAction === "changeRole" && access.assign && !protectedAccess;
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

  return (
    <>
      <div>
        <UserStatusBadge status={user.status} />
      </div>
      <dl className="divide-y rounded-lg border px-3">
        {fields.map(({ label, value }) => (
          <div
            key={label}
            className="grid grid-cols-[minmax(6rem,0.8fr)_minmax(0,1.3fr)] items-baseline gap-3 py-2.5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words text-end font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {editingRole && (
        <UserRoleForm
          actorId={actorId}
          currentRole={user.role.id}
          pending={role.isPending}
          onSubmit={changeRole}
          onCancel={onEditDone}
        />
      )}
    </>
  );
}
