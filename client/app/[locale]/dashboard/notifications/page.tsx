import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { NotificationsScreen } from "@/features/notifications/components/notifications-screen";

export default async function NotificationsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="notifications">
      {session && typeof session !== "string" && (
        <NotificationsScreen
          key={session.user.userId}
          userId={session.user.userId}
          dashboard
        />
      )}
    </PageAccess>
  );
}
