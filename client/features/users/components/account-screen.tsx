"use client";

import {
  useCallback,
  useState,
  type ReactNode,
  type ComponentType,
} from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Plus } from "lucide-react";

import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { PageHeading } from "@/components/shared/page-heading";
import { dashboardPath } from "@/features/dashboard/sections";
import { useRouter } from "@/i18n/navigation";

import { UserIdSchema, type AccountRow } from "../users.schema";
import {
  canResendInvitation,
  type UserAccess,
  getUserErrorKey,
  type UserAction,
  type UserEditAction,
} from "../users-ui";
import {
  useResendAccountInvitation,
  type AccountQueries,
} from "../account-queries";
import { UserDetailSheet } from "./user-detail-sheet";
import {
  showInvitationResult,
  type SupportStaffFieldProps,
} from "./user-forms";
import {
  UserDeleteDialog,
  UserStatusDialog,
  type UserActionProps,
} from "./user-row-actions";

export function AccountScreen({
  actorId,
  access,
  destination,
  accounts,
  inviteLabel,
  InviteSheet,
  SupportStaffField,
  renderTable,
}: {
  actorId: string;
  access: UserAccess;
  destination: "users" | "customers";
  accounts: AccountQueries;
  inviteLabel: string;
  InviteSheet: ComponentType<{ actorId: string; onClose: () => void }>;
  SupportStaffField?: ComponentType<SupportStaffFieldProps>;
  renderTable: (
    props: UserActionProps & { onUsersDeleted: (userIds: string[]) => void },
  ) => ReactNode;
}) {
  const t = useTranslations("users");
  const locale = useLocale();
  const dashboard = useTranslations("dashboard");
  const params = useSearchParams();
  const router = useRouter();
  const [inviting, setInviting] = useState(false);
  const [deleting, setDeleting] = useState<string>();
  const [edit, setEdit] = useState<{
    userId: string;
    action: UserEditAction;
  } | null>(null);
  const [statusChange, setStatusChange] = useState<{
    user: AccountRow;
    action: "lock" | "unlock";
  } | null>(null);
  const { mutate: resendInvitation, isPending: resendingInvitation } =
    useResendAccountInvitation(actorId, accounts);
  const records = params.getAll("record");
  const recordId =
    access.detail && records.length === 1
      ? UserIdSchema.safeParse(records[0]).data
      : undefined;
  const openRecord = useCallback(
    (userId?: string, action?: UserEditAction) => {
      const query = new URLSearchParams(window.location.search);
      setEdit(userId && action ? { userId, action } : null);

      if (userId) {
        query.set("record", userId);
      } else {
        query.delete("record");
      }

      router.replace(
        dashboardPath(destination) + (query.size ? "?" + query.toString() : ""),
        {
          scroll: false,
        },
      );
    },
    [destination, router],
  );

  const handleAction = useCallback(
    (action: UserAction, user: AccountRow) => {
      switch (action) {
        case "viewDetails":
          openRecord(user.userId);
          break;
        case "editProfile":
        case "changeRole":
          openRecord(user.userId, action);
          break;
        case "lock":
        case "unlock":
          setStatusChange({ user, action });
          break;
        case "delete":
          setDeleting(user.userId);
          break;
        case "resendInvitation":
          if (
            access.resend &&
            !resendingInvitation &&
            canResendInvitation(user, Date.now())
          ) {
            resendInvitation(
              { userId: user.userId, locale },
              {
                onSuccess: (result) => showInvitationResult(result, t),
                onError: (error) =>
                  toast.add({
                    type: "error",
                    title: t(getUserErrorKey(error)),
                  }),
              },
            );
          }

          break;
      }
    },
    [
      access.resend,
      locale,
      openRecord,
      resendInvitation,
      resendingInvitation,
      t,
    ],
  );

  function closeDeletedRecord(userIds: string[]) {
    if (recordId && userIds.includes(recordId)) {
      openRecord();
    }
  }

  return (
    <>
      <PageHeading
        title={dashboard(`nav.${destination}`)}
        description={dashboard(`descriptions.${destination}`)}
        action={
          access.invite && (
            <Button onClick={() => setInviting(true)}>
              <Plus />
              {inviteLabel}
            </Button>
          )
        }
      />
      {access.list ? (
        renderTable({
          actorId,
          access,
          resendingInvitation,
          onAction: handleAction,
          onUsersDeleted: closeDeletedRecord,
        })
      ) : (
        <PageError status={403} description={t("noAccess")} />
      )}
      {inviting && access.invite ? (
        <InviteSheet actorId={actorId} onClose={() => setInviting(false)} />
      ) : (
        recordId && (
          <UserDetailSheet
            onEdit={() => openRecord(recordId, "editProfile")}
            onDelete={() => setDeleting(recordId)}
            internal={destination === "users"}
            accounts={accounts}
            key={recordId}
            actorId={actorId}
            recordId={recordId}
            access={access}
            SupportStaffField={SupportStaffField}
            editAction={
              edit && edit.userId === recordId ? edit.action : undefined
            }
            onEditDone={() => setEdit(null)}
            onClose={() => openRecord()}
          />
        )
      )}
      {statusChange && access.edit && (
        <UserStatusDialog
          accounts={accounts}
          actorId={actorId}
          user={statusChange.user}
          action={statusChange.action}
          onClose={() => setStatusChange(null)}
        />
      )}
      {deleting && access.delete && (
        <UserDeleteDialog
          actorId={actorId}
          userIds={[deleting]}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => closeDeletedRecord([deleting])}
        />
      )}
    </>
  );
}
