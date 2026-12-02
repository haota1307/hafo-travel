import { Types } from 'mongoose';

import { sortInternalUsers } from '@identity/user/internal-user-list';
import type { ManagedAccountRecord } from '@identity/user/repositories/managed-account.repository';

const role = { _id: new Types.ObjectId(), name: 'administrator' };
const account = {
  _id: new Types.ObjectId(),
  userId: 'account-a',
  firstName: 'Zed',
  lastName: 'An',
  email: 'user2@example.test',
  role,
  status: 'active',
  initialAdministrator: false,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
} satisfies ManagedAccountRecord;

const users: ManagedAccountRecord[] = [
  {
    ...account,
    _id: new Types.ObjectId(),
    userId: 'account-b',
    firstName: 'An',
    lastName: 'Trần',
    email: 'user10@example.test',
    role: { ...role, name: 'operator', displayName: 'Điều hành' },
    status: 'pending',
  },
  account,
];

it('sorts internal accounts by displayed names, statuses and email addresses', () => {
  const [operator, administrator] = users;

  expect(
    sortInternalUsers(users, { field: 'name', locale: 'vi', direction: 1 }),
  ).toEqual([administrator, operator]);
  expect(
    sortInternalUsers(users, { field: 'name', locale: 'en', direction: 1 }),
  ).toEqual([operator, administrator]);
  expect(
    sortInternalUsers(users, { field: 'role', locale: 'vi', direction: -1 }),
  ).toEqual([administrator, operator]);
  expect(
    sortInternalUsers(users, { field: 'status', locale: 'vi', direction: 1 }),
  ).toEqual([operator, administrator]);
  expect(
    sortInternalUsers(users, { field: 'status', locale: 'en', direction: 1 }),
  ).toEqual([administrator, operator]);
  expect(
    sortInternalUsers(users, { field: 'email', locale: 'vi', direction: 1 }),
  ).toEqual([administrator, operator]);
});
