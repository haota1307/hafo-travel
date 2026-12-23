import { getPagePermissions } from "./page-permissions";
import type { Destination } from "./sections";

export type OverviewPermissions = {
  bookings: boolean;
  payments: boolean;
  customers: boolean;
  inquiries: boolean;
  departures: boolean;
  departureOperations: boolean;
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
  function canView(section: Destination) {
    return getPagePermissions(section, permissions).canView;
  }

  return {
    bookings: canView("bookings"),
    payments: canView("transactions"),
    customers: canView("customers"),
    inquiries: canView("inquiries"),
    departures: canView("departures"),
    departureOperations: canView("overview") && canView("departure-operations"),
    tours: canView("tours"),
  };
}
