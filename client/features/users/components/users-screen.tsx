"use client";
import { useTranslations } from "next-intl";
import { getUserAccess } from "../users-ui";
import { internalAccountQueries } from "../users.queries";
import { AccountScreen } from "./account-screen";
import { InviteUserSheet } from "./invite-user-sheet";
import { UsersTable } from "./users-table";

export function UsersScreen({
  actorId,
  permissions,
}: {
  actorId: string;
  permissions: string[];
}) {
  const t = useTranslations("users");

  return (
    <AccountScreen
      actorId={actorId}
      access={getUserAccess(permissions)}
      destination="users"
      accounts={internalAccountQueries}
      inviteLabel={t("invite")}
      InviteSheet={InviteUserSheet}
      renderTable={(props) => <UsersTable {...props} />}
    />
  );
}
