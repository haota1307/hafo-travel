import { PERMISSION } from '@common/constants/enum/role.enum';

const requiredPermissions = new Map<PERMISSION, PERMISSION[]>([
  [
    PERMISSION.UI_DASHBOARD_ROLES,
    [PERMISSION.ROLE_GET_ALL, PERMISSION.ROLE_GET_BY_ID],
  ],
  [PERMISSION.UI_DASHBOARD_PERMISSIONS, [PERMISSION.ROLE_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_AUDIT_LOGS, [PERMISSION.AUDIT_GET_ALL]],
  [PERMISSION.ROLE_UPDATE, [PERMISSION.ROLE_GET_BY_ID]],
  [PERMISSION.USER_ASSIGN_ROLES, [PERMISSION.ROLE_GET_ALL]],
]);

export function applyPermissionChanges(
  permissions: PERMISSION[],
  grant: PERMISSION[],
  revoke: PERMISSION[],
) {
  const next = new Set(permissions);
  const removedRequirements = new Set<PERMISSION>();

  for (const permission of grant) {
    next.add(permission);

    for (const requirement of requiredPermissions.get(permission) ?? []) {
      next.add(requirement);
    }
  }

  for (const permission of revoke) {
    next.delete(permission);

    for (const requirement of requiredPermissions.get(permission) ?? []) {
      removedRequirements.add(requirement);
    }
  }

  const retainedRequirements = new Set(
    [...next].flatMap(
      (permission) => requiredPermissions.get(permission) ?? [],
    ),
  );

  for (const requirement of removedRequirements) {
    if (!retainedRequirements.has(requirement)) {
      next.delete(requirement);
    }
  }

  return [...next];
}
