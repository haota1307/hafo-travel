import {
  CalendarDays,
  CreditCard,
  FileText,
  LayoutDashboard,
  Map,
  MessagesSquare,
  NotebookTabs,
  ScrollText,
  Settings,
  UserRoundKey,
  UserRoundShield,
  UsersRound,
} from "lucide-react";

const sampleSections = [
  "inquiries",
  "tours",
  "departures",
  "bookings",
  "payments",
  "content",
] as const;

export type SampleSection = (typeof sampleSections)[number];

export type Destination =
  | SampleSection
  | "users"
  | "roles"
  | "overview"
  | "permissions"
  | "audit-logs"
  | "site-settings";

export const navigation: { label: string; pages: Destination[] }[] = [
  {
    label: "operations",
    pages: [
      "overview",
      "inquiries",
      "tours",
      "departures",
      "bookings",
      "payments",
    ],
  },
  {
    label: "administration",
    pages: [
      "content",
      "users",
      "roles",
      "permissions",
      "audit-logs",
      "site-settings",
    ],
  },
];

const sharedPagePermissions: Partial<Record<Destination, Destination>> = {
  "site-settings": "content",
};

export const permissionDestinations = navigation.flatMap(({ pages }) =>
  pages.filter((page) => !sharedPagePermissions[page]),
);

export const sectionIcons = {
  overview: LayoutDashboard,
  inquiries: MessagesSquare,
  tours: Map,
  departures: CalendarDays,
  bookings: NotebookTabs,
  payments: CreditCard,
  content: FileText,
  "site-settings": Settings,
  users: UsersRound,
  roles: UserRoundShield,
  permissions: UserRoundKey,
  "audit-logs": ScrollText,
};

export function dashboardPath(section: Destination, id?: string) {
  const base = section === "overview" ? "/dashboard" : `/dashboard/${section}`;

  return id ? `${base}?record=${encodeURIComponent(id)}` : base;
}

export function dashboardPermission(destination: Destination) {
  const page = sharedPagePermissions[destination] ?? destination;

  return `UI:${dashboardPath(page).slice(1)}`;
}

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
    pages.filter((page) => permissions.includes(dashboardPermission(page))),
  );
}

export function visibleNavigation(destinations: Destination[]) {
  return navigation
    .map((group) => ({
      ...group,
      pages: group.pages.filter((page) => destinations.includes(page)),
    }))
    .filter((group) => group.pages.length > 0);
}

export function isSampleSection(value: string): value is SampleSection {
  return sampleSections.some((section) => section === value);
}

export function normalizeSearch(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replaceAll("đ", "d");
}
