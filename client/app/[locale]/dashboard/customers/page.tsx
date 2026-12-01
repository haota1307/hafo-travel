import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { CustomersScreen } from "@/features/customers/components/customers-screen";

export default async function CustomersPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="customers">
      {session && typeof session !== "string" && (
        <CustomersScreen
          roleId={session.user.roles[0].id}
          key={session.user.userId}
          actorId={session.user.userId}
          permissions={session.permissions}
        />
      )}
    </PageAccess>
  );
}
