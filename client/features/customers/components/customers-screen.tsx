"use client";

import { useTranslations } from "next-intl";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { AccountScreen } from "@/features/users/components/account-screen";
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
  const { canView, canCreate, canEdit } = usePagePermissions(
    "customers",
    permissions,
  );
  const canViewSupportStaff = usePagePermissions(
    "users",
    permissions,
  ).canViewDetails;

  return (
    <AccountScreen
      actorId={actorId}
      access={{
        list: canView,
        detail: canView,
        invite: canCreate,
        resend: canCreate,
        edit: canEdit,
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
