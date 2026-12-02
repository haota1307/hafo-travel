"use client";
import { useTranslations } from "next-intl";
import { AccountScreen } from "@/features/users/components/account-screen";
import { customerAccountQueries } from "../customers.queries";
import { CustomerInviteSheet } from "./customer-invite-sheet";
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
  const canRead = permissions.includes("customer.get_all");
  const canInvite = permissions.includes("customer.create");

  return (
    <AccountScreen
      actorId={actorId}
      access={{
        list: canRead,
        detail: canRead,
        invite: canInvite,
        resend: canInvite,
        edit: permissions.includes("customer.update"),
        assign: false,
        delete: false,
      }}
      destination="customers"
      accounts={customerAccountQueries}
      inviteLabel={t("add")}
      InviteSheet={CustomerInviteSheet}
      renderTable={(props) => <CustomersTable {...props} roleId={roleId} />}
    />
  );
}
