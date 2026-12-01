import { PageAccess } from "@/features/auth/components/page-access";
import { readPageSession } from "@/features/auth/auth.server";
import { DashboardOverview } from "@/features/dashboard/components/dashboard-overview";
import { DashboardSampleDataProvider } from "@/features/dashboard/components/dashboard-sample-data";

export default async function DashboardPage() {
  const session = await readPageSession();
  const inquiryReader =
    session &&
    typeof session !== "string" &&
    session.permissions.includes("UI:dashboard/inquiries") &&
    session.permissions.includes("inquiry.get_all")
      ? { actorId: session.user.userId, roleId: session.user.roles[0].id }
      : null;

  return (
    <PageAccess scope="dashboard" destination="overview">
      <DashboardSampleDataProvider>
        <DashboardOverview
          inquiryReader={inquiryReader}
          today={new Date().toISOString()}
        />
      </DashboardSampleDataProvider>
    </PageAccess>
  );
}
