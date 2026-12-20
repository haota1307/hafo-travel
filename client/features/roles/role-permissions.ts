import {
  pageActions,
  permissionActions,
  permissionDestinations,
  requiredPermissions,
  type Destination,
  type PermissionAction,
} from "@/features/dashboard/permissions.generated";

export {
  applyPermissionChanges,
  permissionActions,
} from "@/features/dashboard/permissions.generated";

export function getPermissionRows(catalog?: ReadonlySet<string>) {
  return permissionDestinations.flatMap<{
    page: Destination;
    actions: Map<PermissionAction, string[]>;
  }>((page) => {
    const group = pageActions(page);
    const actions = new Map<PermissionAction, string[]>();

    for (const action of permissionActions) {
      const permissions = group[action].filter(
        (permission) => !catalog || catalog.has(permission),
      );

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
