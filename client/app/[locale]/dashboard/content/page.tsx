import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { WebsiteContentScreen } from "@/features/website-content/components/website-content-screen";

export default async function ContentPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="content">
      {session && typeof session !== "string" && (
        <WebsiteContentScreen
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
