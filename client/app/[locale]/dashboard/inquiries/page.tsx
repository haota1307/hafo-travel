import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { InquiriesScreen } from "@/features/inquiries/components/inquiries-screen";

export default async function InquiriesPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="inquiries">
      {session && typeof session !== "string" && (
        <InquiriesScreen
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
