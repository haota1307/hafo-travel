import { getLocale } from "next-intl/server";
import { PageAccess } from "@/features/auth/components/page-access";
import { readPageSession } from "@/features/auth/auth.server";
import { DashboardOverview } from "@/features/dashboard/components/dashboard-overview";
import { getPublicTourLabels } from "@/features/tours/tours.server";

export default async function DashboardPage() {
  const [session, locale] = await Promise.all([readPageSession(), getLocale()]);
  const account = session && typeof session !== "string" ? session : null;
  const reader = account && {
    actorId: account.user.userId,
    roleId: account.user.roles[0].id,
  };
  const inquiryReader =
    account?.permissions.includes("UI:dashboard/inquiries") &&
    account.permissions.includes("inquiry.get_all")
      ? reader
      : null;
  const departureReader =
    account?.permissions.includes("UI:dashboard/departures") &&
    account.permissions.includes("departure.get_all")
      ? reader
      : null;
  const retreatLabels = inquiryReader ? await getPublicTourLabels(locale) : {};

  return (
    <PageAccess scope="dashboard" destination="overview">
      <DashboardOverview
        inquiryReader={inquiryReader}
        departureReader={departureReader}
        retreatLabels={retreatLabels}
        today={new Date().toISOString()}
      />
    </PageAccess>
  );
}
