import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { ToursScreen } from "@/features/tours/components/tours-screen";

export default async function ToursPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="tours">
      {session && typeof session !== "string" && (
        <ToursScreen
          key={session.user.userId}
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
