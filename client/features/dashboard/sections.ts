import {
  type LucideIcon,
  Banknote,
  BookOpen,
  CalendarDays,
  CalendarX2,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  Map,
  MapPinned,
  MessagesSquare,
  NotebookTabs,
  ReceiptText,
  ScrollText,
  Settings,
  Star,
  UserRoundKey,
  UserRoundShield,
  UsersRound,
  Workflow,
} from "lucide-react";

import {
  catalogTabs,
  type CatalogTab,
  dashboardPages,
  dashboardPath,
  dashboardPermission,
  permissionDestinations,
  type Destination,
} from "./permissions.generated";
import { getPagePermissions } from "./page-permissions";

export {
  dashboardPath,
  dashboardPermission,
  permissionDestinations,
  type Destination,
} from "./permissions.generated";

export const navigation: { label?: string; pages: Destination[] }[] = [];

for (const page of permissionDestinations) {
  const label = dashboardPages[page].group;
  const group = navigation.find((candidate) => candidate.label === label);

  if (group) {
    group.pages.push(page);
  } else {
    navigation.push(label ? { label, pages: [page] } : { pages: [page] });
  }
}

export const sectionIcons = {
  overview: LayoutDashboard,
  inquiries: MessagesSquare,
  tours: Map,
  reviews: Star,
  catalogs: MapPinned,
  departures: CalendarDays,
  "departure-operations": ClipboardList,
  bookings: NotebookTabs,
  payments: CreditCard,
  transactions: Banknote,
  refunds: ReceiptText,
  content: FileText,
  knowledge: BookOpen,
  "site-settings": Settings,
  users: UsersRound,
  customers: UsersRound,
  roles: UserRoundShield,
  permissions: UserRoundKey,
  sagas: Workflow,
  "audit-logs": ScrollText,
} satisfies Record<Destination, LucideIcon>;

export function withSystemDashboardPermissions(
  roleName: string,
  permissions: string[],
) {
  const access = dashboardPermission("permissions");

  if (
    roleName === "administrator" &&
    permissions.includes(dashboardPermission("roles")) &&
    !permissions.includes(access)
  ) {
    return [...permissions, access];
  }

  return permissions;
}

export function accessibleDestinations(permissions: readonly string[]) {
  return navigation.flatMap(({ pages }) =>
    pages.filter((page) =>
      page === "sagas" ||
      page === "refunds" ||
      page === "departure-operations" ||
      page === "reviews" ||
      page === "knowledge" ||
      page === "catalogs"
        ? getPagePermissions(page, permissions).canView
        : permissions.includes(dashboardPermission(page)),
    ),
  );
}

export const catalogSlugs = {
  destinations: "destinations",
  meetingPoints: "meeting-points",
  agePolicies: "age-policies",
} satisfies Record<CatalogTab, string>;

export const knowledgePages = ["documents", "sources", "preview"] as const;

export type KnowledgePage = (typeof knowledgePages)[number];

type NavigationPage =
  Destination | CatalogTab | KnowledgePage | "booking-cancellations";

export function isKnowledgePage(page: string): page is KnowledgePage {
  return knowledgePages.some((item) => item === page);
}

export function isCatalogPage(page: NavigationPage): page is CatalogTab {
  return Object.hasOwn(catalogSlugs, page);
}

export function accessibleCatalogs(permissions: readonly string[]) {
  return catalogTabs.filter(
    (catalog) => getPagePermissions("catalogs", permissions, catalog).canView,
  );
}

export function canViewBookingCancellations(permissions: readonly string[]) {
  return (
    getPagePermissions("bookings", permissions).canView &&
    getPagePermissions("departure-operations", permissions).canViewDetails
  );
}

export function navigationPath(page: NavigationPage) {
  if (isKnowledgePage(page)) {
    return dashboardPath("knowledge") + "/" + page;
  }

  if (isCatalogPage(page)) {
    return dashboardPath("catalogs") + "/" + catalogSlugs[page];
  }

  return page === "booking-cancellations"
    ? dashboardPath("bookings") + "/cancellations"
    : dashboardPath(page);
}

export function navigationIcon(page: Destination | "booking-cancellations") {
  return page === "booking-cancellations" ? CalendarX2 : sectionIcons[page];
}

export function visibleNavigation(
  destinations: Destination[],
  showCancellations = false,
  catalogs: CatalogTab[] = [],
) {
  return navigation
    .map((group) => ({
      ...group,
      pages: group.pages
        .filter((page) => destinations.includes(page))
        .flatMap<NavigationPage>((page) => {
          if (page === "knowledge") {
            return knowledgePages;
          }

          if (page === "catalogs") {
            return catalogs;
          }

          return page === "bookings" && showCancellations
            ? [page, "booking-cancellations"]
            : [page];
        }),
    }))
    .filter((group) => group.pages.length > 0);
}

export function normalizeSearch(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replaceAll("đ", "d");
}
