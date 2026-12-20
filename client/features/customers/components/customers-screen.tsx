"use client";

import { useTranslations } from "next-intl";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { AccountScreen } from "@/features/users/components/account-screen";
import { getUserAccess } from "@/features/users/users-ui";
import { customerAccountQueries } from "../customers.queries";
import { CustomerInviteSheet } from "./customer-invite-sheet";
import { CustomerSupportStaffField } from "./customer-support-staff-field";
import { CustomersTable } from "./customers-table";

export function CustomersScreen({
  actorId,
  roleId,
  permissions,
}: {
  actorId: string;
  roleId: string;
  permissions: string[];
}) {
  const t = useTranslations("customers");
  const access = usePagePermissions("customers", permissions);
  const canRead = access.canView;
  const canInvite = access.canCreate;
  const canViewSupportStaff = getUserAccess(permissions).detail;

  return (
    <AccountScreen
      actorId={actorId}
      access={{
        list: canRead,
        detail: canRead,
        invite: canInvite,
        resend: canInvite,
        edit: access.canEdit,
        assign: false,
        delete: false,
      }}
      destination="customers"
      accounts={customerAccountQueries}
      inviteLabel={t("add")}
      InviteSheet={CustomerInviteSheet}
      SupportStaffField={CustomerSupportStaffField}
      renderTable={(props) => (
        <CustomersTable
          {...props}
          roleId={roleId}
          canViewSupportStaff={canViewSupportStaff}
        />
      )}
    />
  );
}
