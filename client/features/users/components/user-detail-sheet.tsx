"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { getRoleName } from "@/features/roles/roles-ui";

import { useGetAccount, type AccountQueries } from "../account-queries";
import { useUpdateUsersRole } from "../users.queries";
import type { InternalUser } from "../users.schema";
import {
  getUserErrorKey,
  getUserName,
  type UserAccess,
  type UserEditAction,
} from "../users-ui";
import { EditUserProfileForm, UserRoleForm } from "./user-forms";
import { UserStatusBadge } from "./user-status-badge";

export function UserDetailSheet({
  accounts,
  actorId,
  recordId,
  access,
  editAction,
  onEditDone,
  onClose,
}: {
  actorId: string;
  accounts: AccountQueries;
  recordId: string;
  access: UserAccess;
  editAction?: UserEditAction;
  onEditDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("users");
  const locale = useLocale();
  const detail = useGetAccount(actorId, recordId, accounts);
  const user = detail.isSuccess ? detail.data : undefined;

  return (
    <DashboardSheet onClose={onClose}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetDescription>
          {t(
            editAction === "editProfile" && access.edit
              ? "editProfile"
              : "detail",
          )}
        </SheetDescription>
        <SheetTitle className="text-xl font-semibold">
          {user ? getUserName(user, locale) : t("account")}
        </SheetTitle>
      </SheetHeader>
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
        {user && (
          <UserDetail
            accounts={accounts}
            user={user}
            actorId={actorId}
            access={access}
            editAction={editAction}
            onEditDone={onEditDone}
          />
        )}
      </div>
    </DashboardSheet>
  );
}

function UserDetail({
  accounts,
  user,
  actorId,
  access,
  editAction,
  onEditDone,
}: {
  accounts: AccountQueries;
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
  const role = useUpdateUsersRole(actorId);
  const protectedAccess = user.accessProtected || user.userId === actorId;
  const editingProfile = editAction === "editProfile" && access.edit;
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
    role.mutate(
      { userIds: [user.userId], roleId },
      {
        onSuccess: ({ updated, failures }) => {
          if (!updated.length) {
            toast.add({
              type: "error",
              title: t(getUserErrorKey(failures.get(user.userId))),
            });

            return;
          }

          toast.add({ type: "success", title: t("roleUpdated") });
          onEditDone();
        },
      },
    );
  }

  if (editingProfile) {
    return (
      <EditUserProfileForm
        key={user.userId}
        accounts={accounts}
        actorId={actorId}
        user={user}
        onDone={onEditDone}
      />
    );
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
