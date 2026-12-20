import { dashboardPermission, type Destination } from "./sections";

export type OverviewPermissions = {
  bookings: boolean;
  payments: boolean;
  customers: boolean;
  inquiries: boolean;
  departures: boolean;
  tours: boolean;
};

const rankingPermissions = [
  ["revenue", "payments"],
  ["confirmedOrders", "bookings"],
  ["rankingInquiries", "inquiries"],
] as const;

export type OverviewRankingCriterion = (typeof rankingPermissions)[number][0];

export function getOverviewRankingCriteria(permissions: OverviewPermissions) {
  return permissions.tours
    ? rankingPermissions
        .filter(([, permission]) => permissions[permission])
        .map(([criterion]) => criterion)
    : [];
}

export function getOverviewPermissions(
  permissions: readonly string[],
): OverviewPermissions {
  const grants = new Set(permissions);

  function canView(section: Destination, readPermission?: string) {
    return (
      grants.has(dashboardPermission(section)) &&
      (!readPermission || grants.has(readPermission))
    );
  }

  return {
    bookings: canView("bookings", "booking.get_all"),
    payments: canView("transactions", "payment.read"),
    customers: canView("customers", "customer.get_all"),
    inquiries: canView("inquiries", "inquiry.get_all"),
    departures: canView("departures", "departure.get_all"),
    tours: canView("tours", "tour.get_all"),
  };
}
