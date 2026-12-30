import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { SagasScreen } from "@/features/sagas/components/sagas-screen";

export default async function SagasPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="sagas">
      {session && typeof session !== "string" && (
        <SagasScreen
          key={session.user.userId + ":" + session.user.roles[0].id}
          readerId={session.user.userId}
          readerRoleId={session.user.roles[0].id}
          permissions={session.permissions}
        />
      )}
    </PageAccess>
  );
}
