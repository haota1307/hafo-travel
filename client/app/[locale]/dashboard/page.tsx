import { getLocale } from "next-intl/server";
import { PageAccess } from "@/features/auth/components/page-access";
import { readPageSession } from "@/features/auth/auth.server";
import { DashboardOverview } from "@/features/dashboard/components/dashboard-overview";
import { getOverviewPermissions } from "@/features/dashboard/overview-permissions";
import { getPublicTourLabels } from "@/features/tours/tours.server";

export default async function DashboardPage() {
  const [session, locale] = await Promise.all([readPageSession(), getLocale()]);
  const account = session && typeof session !== "string" ? session : null;
  const reader = account && {
    actorId: account.user.userId,
    roleId: account.user.roles[0].id,
  };
  const permissions = account?.permissions ?? [];
  const view = getOverviewPermissions(permissions);
  const inquiryReader = view.inquiries ? reader : null;
  const departureReader = view.departures ? reader : null;
  const retreatLabels = inquiryReader ? await getPublicTourLabels(locale) : {};

  return (
    <PageAccess scope="dashboard" destination="overview">
      <DashboardOverview
        paymentReader={view.payments ? reader : null}
        bookingReader={view.bookings ? reader : null}
        customerReader={view.customers ? reader : null}
        inquiryReader={inquiryReader}
        departureReader={departureReader}
        departureOperationReader={view.departureOperations ? reader : null}
        retreatLabels={retreatLabels}
        permissions={permissions}
        today={new Date().toISOString()}
      />
    </PageAccess>
  );
}
