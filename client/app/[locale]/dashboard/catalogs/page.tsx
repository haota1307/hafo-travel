import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { CatalogsScreen } from "@/features/catalogs/components/catalogs-screen";

export default async function CatalogsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="catalogs">
      {session && typeof session !== "string" && (
        <CatalogsScreen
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
