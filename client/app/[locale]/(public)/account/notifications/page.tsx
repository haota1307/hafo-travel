import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { NotificationsScreen } from "@/features/notifications/components/notifications-screen";

export const metadata = { robots: { index: false, follow: false } };

export default async function NotificationsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="account">
      {session && typeof session !== "string" && (
        <div className="page-padding">
          <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">
            <NotificationsScreen
              key={session.user.userId}
              userId={session.user.userId}
            />
          </div>
        </div>
      )}
    </PageAccess>
  );
}
