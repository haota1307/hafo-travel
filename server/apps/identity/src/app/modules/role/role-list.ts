import {
  DASHBOARD_PERMISSIONS,
  PERMISSION,
  ROLE,
} from '@common/constants/enum/role.enum';
import type {
  ListSortLocale,
  ROLE_LIST_SORT_FIELDS,
} from '@common/constants/identity-list-sort.constants';
import type { Role, RoleDisplayNames } from '@common/schemas/role.schema';
import type { ListOrder } from '@common/utils/list-sort.util';

import { effectiveAccountPermissions } from '@identity/role/role-permissions';

const systemRoleNames = {
  [ROLE.ADMINISTRATOR]: { vi: 'Quản trị viên', en: 'Administrator' },
  [ROLE.CLIENT]: { vi: 'Khách hàng', en: 'Customer' },
};

export function getLocalizedRoleName(
  role: RoleDisplayNames & { name: string },
  locale: ListSortLocale,
) {
  if (role.name === ROLE.ADMINISTRATOR || role.name === ROLE.CLIENT) {
    return systemRoleNames[role.name][locale];
  }

  const localized = locale === 'en' ? role.displayNameEn : role.displayNameVi;
  const alternate = locale === 'en' ? role.displayNameVi : role.displayNameEn;

  return (
    localized?.trim() ||
    role.displayName?.trim() ||
    alternate?.trim() ||
    role.name
  );
}

function getRoleScope({ name, permissions }: Role) {
  const granted = new Set(effectiveAccountPermissions(name, permissions));

  if (
    name === ROLE.ADMINISTRATOR &&
    granted.has(PERMISSION.UI_DASHBOARD_ROLES)
  ) {
    granted.add(PERMISSION.UI_DASHBOARD_PERMISSIONS);
  }

  const pages = DASHBOARD_PERMISSIONS.filter((permission) =>
    granted.has(permission),
  ).length;
  const api = [...granted].filter(
    (permission) =>
      !permission.startsWith('UI:') && permission !== PERMISSION.USER_DELETE,
  ).length;

  return { pages, api };
}

export function sortRoles(
  roles: Role[],
  memberCounts: ReadonlyMap<string, number>,
  {
    field,
    locale,
    direction,
  }: ListOrder<(typeof ROLE_LIST_SORT_FIELDS)[number]>,
) {
  const collator = new Intl.Collator(
    locale,
    field === 'code' ? { numeric: true, sensitivity: 'base' } : undefined,
  );
  const compare: Record<typeof field, (left: Role, right: Role) => number> = {
    name: (left, right) =>
      collator.compare(
        getLocalizedRoleName(left, locale),
        getLocalizedRoleName(right, locale),
      ),
    code: (left, right) => collator.compare(left.name, right.name),
    scope: (left, right) => {
      const leftScope = getRoleScope(left);
      const rightScope = getRoleScope(right);

      return (
        leftScope.pages - rightScope.pages || leftScope.api - rightScope.api
      );
    },
    members: (left, right) =>
      (memberCounts.get(left.id) ?? 0) - (memberCounts.get(right.id) ?? 0),
  };

  return roles.toSorted(
    (left, right) =>
      direction * compare[field](left, right) ||
      left.id.localeCompare(right.id),
  );
}
