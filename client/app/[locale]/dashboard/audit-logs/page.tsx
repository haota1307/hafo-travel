import { AuditLogsScreen } from "@/features/audit-logs/components/audit-logs-screen";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { getPagePermissions } from "@/features/dashboard/page-permissions";

export default async function AuditLogsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="audit-logs">
      {session && typeof session !== "string" && (
        <AuditLogsScreen
          key={session.user.userId + ":" + session.user.roles[0].id}
          readerId={session.user.userId}
          readerRoleId={session.user.roles[0].id}
          canRead={
            getPagePermissions("audit-logs", session.permissions).canView
          }
        />
      )}
    </PageAccess>
  );
}
