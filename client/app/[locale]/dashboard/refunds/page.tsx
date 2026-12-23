import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { RefundsScreen } from "@/features/refunds/components/refunds-screen";

export default async function RefundsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="refunds">
      {session && typeof session !== "string" && (
        <RefundsScreen
          actorName={session.user.fullName}
          reader={{
            actorId: session.user.userId,
            roleId: session.user.roles[0].id,
          }}
          permissions={session.permissions}
        />
      )}
    </PageAccess>
  );
}
