export const permissionActions = ["view", "create", "edit", "delete"] as const;

export type PermissionAction = (typeof permissionActions)[number];

type Page = {
  group?: string;
  read?: string[];
  details?: string[];
  create?: string[];
  edit?: string[];
  delete?: string[];
};

const catalogActions = {
  destinations: {
    view: ["destination.get_all"],
    create: ["destination.create"],
    edit: ["destination.update"],
    delete: ["destination.delete"],
  },
  meetingPoints: {
    view: ["meeting_point.get_all"],
    create: ["meeting_point.create"],
    edit: ["meeting_point.update"],
    delete: ["meeting_point.delete"],
  },
  agePolicies: {
    view: ["age_policy.get_all"],
    create: ["age_policy.create"],
    edit: ["age_policy.update"],
    delete: ["age_policy.delete"],
  },
};

export type CatalogTab = keyof typeof catalogActions;

export const catalogTabs = Object.keys(catalogActions) as CatalogTab[];

const pages = {
  overview: {},
  inquiries: {
    group: "sales",
    read: ["inquiry.get_all"],
    create: ["inquiry.create"],
    edit: ["inquiry.update"],
    delete: ["inquiry.delete"],
  },
  bookings: {
    group: "sales",
    read: ["booking.get_all"],
    create: ["booking.create"],
    edit: [
      "booking.update",
      "booking.confirm",
      "booking.cancel",
      "booking.change_departure",
      "booking.adjust_price",
    ],
  },
  tours: {
    group: "tourManagement",
    read: ["tour.get_all"],
    create: ["tour.create"],
    edit: ["tour.update", "tour.publish"],
    delete: ["tour.delete"],
  },
  reviews: {
    group: "tourManagement",
    read: ["review.get_all"],
    edit: ["review.reply", "review.moderate"],
  },
  departures: {
    group: "tourManagement",
    read: ["departure.get_all"],
    create: ["departure.create"],
    edit: ["departure.update"],
    delete: ["departure.delete"],
  },
  "departure-operations": {
    group: "tourManagement",
    read: ["departure_operation.get_all"],
    details: ["departure_operation.get_detail"],
    edit: [
      "departure_operation.update",
      "departure_operation.attendance",
      "departure_operation.notify",
      "departure_operation.confirm",
      "departure_operation.reopen",
      "departure_operation.export",
    ],
  },
  payments: {
    group: "paymentManagement",
    read: ["payment.read"],
    create: ["payment.create", "payment.collect_cash"],
    edit: ["payment.cancel", "payment.void_cash"],
  },
  transactions: {
    group: "paymentManagement",
    read: ["payment.read"],
    edit: ["payment.reconcile", "payment.sync"],
  },
  refunds: {
    group: "paymentManagement",
    read: ["refund.read"],
    create: ["refund.create"],
    edit: ["refund.void"],
  },
  content: {
    group: "administration",
    read: ["website-content.read"],
    create: ["website-content.create"],
    edit: [
      "website-content.update",
      "website-content.publish",
      "website-content.archive",
    ],
  },
  knowledge: {
    group: "administration",
    read: ["knowledge.read"],
    create: ["knowledge.create"],
    edit: ["knowledge.update"],
    delete: ["knowledge.delete"],
  },
  catalogs: { group: "administration" },
  users: {
    group: "administration",
    read: ["user.get_all"],
    details: ["user.get_by_id"],
    create: ["user.create"],
    edit: ["user.update", "user.assign_roles"],
    delete: ["user.delete"],
  },
  customers: {
    group: "administration",
    read: ["customer.get_all"],
    create: ["customer.create"],
    edit: ["customer.update"],
  },
  roles: {
    group: "administration",
    read: ["role.get_all"],
    details: ["role.get_by_id"],
    create: ["role.create"],
    edit: ["role.update"],
    delete: ["role.delete"],
  },
  permissions: { group: "administration", read: ["role.get_all"] },
  sagas: {
    group: "administration",
    read: ["saga.read"],
    edit: ["saga.retry", "saga.resolve"],
  },
  "audit-logs": { group: "administration", read: ["audit.get_all"] },
  "site-settings": {
    group: "administration",
    edit: ["site-settings.update", "media.upload"],
  },
} satisfies Record<string, Page>;

export type Destination = keyof typeof pages;

export const dashboardPages: Record<Destination, Page> = pages;
export const permissionDestinations = Object.keys(pages) as Destination[];

export function dashboardPath(page: Destination, id?: string) {
  const base = page === "overview" ? "/dashboard" : `/dashboard/${page}`;

  return id ? `${base}?record=${encodeURIComponent(id)}` : base;
}

export function dashboardPermission(page: Destination) {
  return "UI:" + dashboardPath(page).slice(1);
}

export function pageActions(page: Destination, tab?: CatalogTab) {
  if (page === "catalogs" && tab) {
    return catalogActions[tab];
  }

  const { create = [], edit = [], delete: remove = [] } = dashboardPages[page];

  return { view: [dashboardPermission(page)], create, edit, delete: remove };
}

export const permissionRows = permissionDestinations.flatMap<{
  page: Destination;
  tab?: CatalogTab;
  actions: Record<PermissionAction, string[]>;
}>((page) =>
  page === "catalogs"
    ? catalogTabs.map((tab) => ({ page, tab, actions: catalogActions[tab] }))
    : [{ page, actions: pageActions(page) }],
);

export const requiredPermissions = new Map<string, string[]>([
  ["destination.create", ["media.upload"]],
  ["destination.update", ["media.upload"]],
  ["site-settings.update", ["media.upload"]],
  ["tour.publish", ["tour.update"]],
  ["website-content.publish", ["website-content.update"]],
  ["user.assign_roles", ["role.get_all"]],
]);

const pageOperations = new Map<string, string[]>();

for (const { page, actions } of permissionRows) {
  const access = dashboardPermission(page);
  const { read = [], details = [] } = dashboardPages[page];
  const {
    view: [view],
    create,
    edit,
    delete: remove,
  } = actions;
  const operations = [...create, ...edit, ...remove];
  const dependencies = view === access ? [...read, ...details] : [access];

  requiredPermissions.set(view, dependencies);
  pageOperations.set(view, operations);

  for (const code of operations) {
    if (code !== "user.assign_roles" && code !== "media.upload") {
      requiredPermissions.set(code, [
        view,
        ...dependencies,
        ...(requiredPermissions.get(code) ?? []),
      ]);
    }
  }
}

export function applyPermissionChanges(
  permissions: readonly string[],
  changes: ReadonlyMap<string, boolean>,
) {
  const next = new Set(permissions);
  const removed = new Set<string>();

  function revoke(code: string) {
    if (!next.delete(code)) {
      return;
    }

    for (const dependency of requiredPermissions.get(code) ?? []) {
      if (!pageOperations.has(dependency)) {
        removed.add(dependency);
      }
    }
  }

  for (const [code, checked] of changes) {
    if (checked) {
      next.add(code);

      for (const dependency of requiredPermissions.get(code) ?? []) {
        next.add(dependency);
      }
    } else {
      revoke(code);
    }
  }

  for (const { page, actions } of permissionRows) {
    const access = dashboardPermission(page);
    const [view] = actions.view;
    const readRevoked = dashboardPages[page].read?.some(
      (code) => changes.get(code) === false,
    );

    if (
      changes.get(access) === false ||
      changes.get(view) === false ||
      readRevoked
    ) {
      if (changes.get(access) === false) {
        revoke(access);
      }

      revoke(view);

      for (const code of pageOperations.get(view) ?? []) {
        revoke(code);
      }
    }
  }

  const retained = new Set(
    [...next].flatMap((code) => requiredPermissions.get(code) ?? []),
  );

  if (retained.has("media.upload") && permissions.includes("media.upload")) {
    next.add("media.upload");
  }

  for (const code of removed) {
    if (!retained.has(code)) {
      next.delete(code);
    }
  }

  return [...next];
}
