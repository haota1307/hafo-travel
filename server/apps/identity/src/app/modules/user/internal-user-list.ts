import type {
  INTERNAL_USER_LIST_SORT_FIELDS,
  ListSortLocale,
} from '@common/constants/identity-list-sort.constants';
import type { ListOrder } from '@common/utils/list-sort.util';

import { getLocalizedRoleName } from '@identity/role/role-list';
import type { ManagedAccountRecord } from '@identity/user/repositories/managed-account.repository';

const statusLabels = {
  vi: { pending: 'Chờ kích hoạt', active: 'Hoạt động', locked: 'Đã khóa' },
  en: { pending: 'Pending activation', active: 'Active', locked: 'Locked' },
};

function getUserName(user: ManagedAccountRecord, locale: ListSortLocale) {
  const names =
    locale === 'vi'
      ? [user.lastName, user.firstName]
      : [user.firstName, user.lastName];

  return names.filter(Boolean).join(' ') || user.email;
}

export function sortInternalUsers(
  users: ManagedAccountRecord[],
  {
    field,
    locale,
    direction,
  }: ListOrder<(typeof INTERNAL_USER_LIST_SORT_FIELDS)[number]>,
) {
  const collator = new Intl.Collator(
    locale,
    field === 'email' ? { numeric: true, sensitivity: 'base' } : undefined,
  );
  const getValue: Record<typeof field, (user: ManagedAccountRecord) => string> =
    {
      name: (user) => getUserName(user, locale),
      email: (user) => user.email,
      role: (user) => getLocalizedRoleName(user.role, locale),
      status: (user) => statusLabels[locale][user.status],
    };

  return users.toSorted(
    (left, right) =>
      direction *
        collator.compare(getValue[field](left), getValue[field](right)) ||
      left.userId.localeCompare(right.userId),
  );
}
