import {
  dashboardPermission,
  permissionDestinations,
  type Destination,
} from "@/features/dashboard/sections";

export const permissionActions = ["view", "create", "edit", "delete"] as const;

type PermissionAction = (typeof permissionActions)[number];

type PagePermissions = Partial<Record<PermissionAction, string[]>>;

const pagePermissions: Partial<Record<Destination, PagePermissions>> = {
  inquiries: {
    create: ["inquiry.create"],
    edit: ["inquiry.update"],
    delete: ["inquiry.delete"],
  },
  tours: {
    create: ["tour.create"],
    edit: ["tour.update", "tour.publish"],
    delete: ["tour.delete"],
  },
  content: {
    create: ["website-content.create"],
    edit: [
      "website-content.update",
      "website-content.publish",
      "website-content.archive",
    ],
  },
  departures: {
    create: ["departure.create"],
    edit: ["departure.update"],
    delete: ["departure.delete"],
  },
  bookings: {
    create: ["booking.create"],
    edit: [
      "booking.update",
      "booking.confirm",
      "booking.cancel",
      "booking.change_departure",
      "booking.adjust_price",
    ],
  },
  payments: {
    create: ["payment.create", "payment.collect_cash"],
    edit: ["payment.cancel", "payment.void_cash"],
  },
  transactions: { edit: ["payment.reconcile", "payment.sync"] },
  customers: { create: ["customer.create"], edit: ["customer.update"] },
  users: {
    view: ["user.get_all", "user.get_by_id"],
    create: ["user.create"],
    edit: ["user.update", "user.assign_roles"],
    delete: ["user.delete"],
  },
  roles: {
    create: ["role.create"],
    edit: ["role.update"],
    delete: ["role.delete"],
  },
  "site-settings": {
    edit: ["site-settings.update", "media.upload"],
  },
};

const requiredPermissions = new Map([
  [dashboardPermission("inquiries"), ["inquiry.get_all"]],
  [dashboardPermission("tours"), ["tour.get_all"]],
  [dashboardPermission("content"), ["website-content.read"]],
  [dashboardPermission("departures"), ["departure.get_all"]],
  [dashboardPermission("bookings"), ["booking.get_all"]],
  [dashboardPermission("payments"), ["payment.read"]],
  [dashboardPermission("transactions"), ["payment.read"]],
  ["tour.publish", ["tour.update"]],
  ["website-content.publish", ["website-content.update"]],
  [dashboardPermission("roles"), ["role.get_all", "role.get_by_id"]],
  [dashboardPermission("permissions"), ["role.get_all"]],
  [dashboardPermission("customers"), ["customer.get_all"]],
  [dashboardPermission("audit-logs"), ["audit.get_all"]],
  ["role.update", ["role.get_by_id"]],
  ["user.assign_roles", ["role.get_all"]],
]);

const paymentActions = new Map<string, string[]>();

for (const page of ["payments", "transactions"] as const) {
  const access = dashboardPermission(page);
  const actions = Object.values(pagePermissions[page] ?? {}).flat();
  paymentActions.set(access, actions);

  for (const permission of actions) {
    requiredPermissions.set(permission, [access, "payment.read"]);
  }
}

export function getPermissionRows(catalog?: ReadonlySet<string>) {
  return permissionDestinations.flatMap<{
    page: Destination;
    actions: Map<PermissionAction, string[]>;
  }>((page) => {
    const access = dashboardPermission(page);
    const group = pagePermissions[page];
    const actions = new Map<PermissionAction, string[]>();

    for (const action of permissionActions) {
      const codes = group?.[action] ?? [];
      const permissions = (
        action === "view" ? [access, ...codes] : codes
      ).filter((permission) => !catalog || catalog.has(permission));

      if (permissions.length > 0) {
        actions.set(action, permissions);
      }
    }

    return actions.size > 0 ? [{ page, actions }] : [];
  });
}

export function getPermissionSelection(
  permissions: readonly string[],
  selected: ReadonlySet<string>,
) {
  const checked = permissions.every((permission) => {
    const dependencies = requiredPermissions.get(permission) ?? [];

    return (
      selected.has(permission) &&
      dependencies.every((dependency) => selected.has(dependency))
    );
  });

  return {
    checked,
    partial:
      !checked && permissions.some((permission) => selected.has(permission)),
  };
}

export function canApplyPermissionChanges(
  changes: ReadonlyMap<string, boolean>,
  catalog: ReadonlySet<string>,
) {
  for (const [permission, checked] of changes) {
    const dependencies = requiredPermissions.get(permission) ?? [];

    if (
      !catalog.has(permission) ||
      (checked && dependencies.some((code) => !catalog.has(code)))
    ) {
      return false;
    }
  }

  return true;
}

export function applyPermissionChanges(
  permissions: readonly string[],
  changes: ReadonlyMap<string, boolean>,
) {
  const next = new Set(permissions);
  const removedRequirements = new Set<string>();

  for (const [permission, checked] of changes) {
    const dependencies = requiredPermissions.get(permission) ?? [];

    if (checked) {
      next.add(permission);

      for (const dependency of dependencies) {
        next.add(dependency);
      }
    } else {
      next.delete(permission);

      for (const dependency of dependencies) {
        if (!paymentActions.has(dependency)) {
          removedRequirements.add(dependency);
        }
      }
    }
  }

  for (const [page, actions] of paymentActions) {
    if (changes.get(page) === false || changes.get("payment.read") === false) {
      next.delete(page);

      for (const permission of actions) {
        next.delete(permission);
      }
    }
  }

  const retainedRequirements = new Set(
    [...next].flatMap(
      (permission) => requiredPermissions.get(permission) ?? [],
    ),
  );

  for (const dependency of removedRequirements) {
    if (!retainedRequirements.has(dependency)) {
      next.delete(dependency);
    }
  }

  return [...next];
}
