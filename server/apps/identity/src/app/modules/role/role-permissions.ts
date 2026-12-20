import { PERMISSION, ROLE } from '@common/constants/enum/role.enum';

const requiredPermissions = new Map<PERMISSION, PERMISSION[]>([
  [
    PERMISSION.UI_DASHBOARD_ROLES,
    [PERMISSION.ROLE_GET_ALL, PERMISSION.ROLE_GET_BY_ID],
  ],
  [PERMISSION.UI_DASHBOARD_PERMISSIONS, [PERMISSION.ROLE_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_CUSTOMERS, [PERMISSION.CUSTOMER_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_INQUIRIES, [PERMISSION.INQUIRY_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_TOURS, [PERMISSION.TOUR_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_CONTENT, [PERMISSION.WEBSITE_CONTENT_READ]],
  [PERMISSION.UI_DASHBOARD_DEPARTURES, [PERMISSION.DEPARTURE_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_BOOKINGS, [PERMISSION.BOOKING_GET_ALL]],
  [PERMISSION.UI_DASHBOARD_PAYMENTS, [PERMISSION.PAYMENT_READ]],
  [PERMISSION.TOUR_PUBLISH, [PERMISSION.TOUR_UPDATE]],
  [PERMISSION.WEBSITE_CONTENT_PUBLISH, [PERMISSION.WEBSITE_CONTENT_UPDATE]],
  [PERMISSION.UI_DASHBOARD_AUDIT_LOGS, [PERMISSION.AUDIT_GET_ALL]],
  [PERMISSION.ROLE_UPDATE, [PERMISSION.ROLE_GET_BY_ID]],
  [PERMISSION.USER_ASSIGN_ROLES, [PERMISSION.ROLE_GET_ALL]],
]);

export function effectiveAccountPermissions(
  name: string,
  permissions: PERMISSION[],
) {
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
