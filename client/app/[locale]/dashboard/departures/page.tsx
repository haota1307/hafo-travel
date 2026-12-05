import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { DeparturesScreen } from "@/features/departures/components/departures-screen";

export default async function DeparturesPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="departures">
      {session && typeof session !== "string" && (
        <DeparturesScreen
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
