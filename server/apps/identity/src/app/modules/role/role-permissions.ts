import { applyPermissionChanges as updatePermissions } from '@common/constants/dashboard-permissions';
import { PERMISSION, ROLE } from '@common/constants/enum/role.enum';

const permissionCatalog = new Set<string>(Object.values(PERMISSION));

export function isRolePermission(code: string): code is PERMISSION {
  return permissionCatalog.has(code);
}

export function legacyPermissionChanges(
  current: PERMISSION[] | undefined,
  next: PERMISSION[] | undefined,
) {
  if (
    !next ||
    !current ||
    current.every((code) => permissionCatalog.has(code))
  ) {
    return undefined;
  }

  return {
    grant: next.filter((code) => !current.includes(code)),
    revoke: current.filter((code) => !next.includes(code)),
  };
}

export function effectiveAccountPermissions(
  name: string,
  permissions: PERMISSION[],
) {
  if (
    name === ROLE.ADMINISTRATOR &&
    permissions.includes(PERMISSION.UI_DASHBOARD_PAYMENTS) &&
    permissions.includes(PERMISSION.PAYMENT_READ) &&
    !permissions.includes(PERMISSION.UI_DASHBOARD_TRANSACTIONS)
  ) {
    permissions = [...permissions, PERMISSION.UI_DASHBOARD_TRANSACTIONS];
  }

  if (
    name === ROLE.ADMINISTRATOR &&
    permissions.includes(PERMISSION.UI_DASHBOARD_BOOKINGS)
  ) {
    permissions = [
      ...new Set([
        ...permissions,
        PERMISSION.BOOKING_GET_ALL,
        PERMISSION.BOOKING_CREATE,
        PERMISSION.BOOKING_UPDATE,
        PERMISSION.BOOKING_CONFIRM,
        PERMISSION.BOOKING_CANCEL,
        PERMISSION.BOOKING_CHANGE_DEPARTURE,
        PERMISSION.BOOKING_ADJUST_PRICE,
      ]),
    ];
  }

  if (
    name === ROLE.ADMINISTRATOR &&
    permissions.includes(PERMISSION.UI_DASHBOARD_CONTENT)
  ) {
    permissions = [
      ...new Set([
        ...permissions,
        PERMISSION.WEBSITE_CONTENT_READ,
        PERMISSION.WEBSITE_CONTENT_CREATE,
        PERMISSION.WEBSITE_CONTENT_UPDATE,
        PERMISSION.WEBSITE_CONTENT_PUBLISH,
        PERMISSION.WEBSITE_CONTENT_ARCHIVE,
      ]),
    ];
  }

  if (
    name === ROLE.ADMINISTRATOR &&
    permissions.includes(PERMISSION.UI_DASHBOARD_USERS) &&
    permissions.includes(PERMISSION.USER_GET_ALL)
  ) {
    return [
      ...new Set([
        ...permissions,
        PERMISSION.UI_DASHBOARD_CUSTOMERS,
        PERMISSION.CUSTOMER_GET_ALL,
        ...(permissions.includes(PERMISSION.USER_CREATE)
          ? [PERMISSION.CUSTOMER_CREATE]
          : []),
        ...(permissions.includes(PERMISSION.USER_UPDATE)
          ? [PERMISSION.CUSTOMER_UPDATE, PERMISSION.USER_DELETE]
          : []),
      ]),
    ];
  }

  return permissions;
}

export function applyPermissionChanges(
  permissions: PERMISSION[],
  grant: PERMISSION[],
  revoke: PERMISSION[],
) {
  const changes = new Map<string, boolean>();

  for (const code of grant) {
    changes.set(code, true);
  }

  for (const code of revoke) {
    changes.set(code, false);
  }

  return updatePermissions(permissions, changes) as PERMISSION[];
}
