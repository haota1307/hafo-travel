import type { Expression } from 'mongoose';

import type {
  AuditAction,
  AuditListSortField,
} from '@common/constants/audit.constants';
import type { ListSortLocale } from '@common/constants/identity-list-sort.constants';

const sortLabels = {
  vi: {
    actions: {
      'role.create': 'Tạo vai trò',
      'role.update': 'Cập nhật vai trò',
      'role.delete': 'Xóa vai trò',
      'user.create': 'Tạo tài khoản',
      'user.update': 'Sửa thông tin',
      'user.assign_roles': 'Đổi vai trò',
      'user.lock': 'Khóa tài khoản',
      'user.unlock': 'Mở khóa tài khoản',
      'user.delete': 'Xóa tài khoản',
    },
    systemRoles: { administrator: 'Quản trị viên', client: 'Khách hàng' },
    role: 'Vai trò',
    user: 'Tài khoản',
    unknownActor: 'Không rõ người thực hiện',
  },
  en: {
    actions: {
      'role.create': 'Create role',
      'role.update': 'Update role',
      'role.delete': 'Delete role',
      'user.create': 'Create account',
      'user.update': 'Edit information',
      'user.assign_roles': 'Change role',
      'user.lock': 'Lock account',
      'user.unlock': 'Unlock account',
      'user.delete': 'Delete account',
    },
    systemRoles: { administrator: 'Administrator', client: 'Customer' },
    role: 'Role',
    user: 'Account',
    unknownActor: 'Unknown person',
  },
} satisfies Record<
  ListSortLocale,
  {
    actions: Record<AuditAction, string>;
    systemRoles: Record<string, string>;
    role: string;
    user: string;
    unknownActor: string;
  }
>;

function labelFor(
  value: Expression,
  labels: Record<string, string>,
  fallback: Expression,
): Expression.Switch {
  return {
    $switch: {
      branches: Object.entries(labels).map(([key, label]) => ({
        case: { $eq: [value, key] },
        then: label,
      })),
      default: fallback,
    },
  };
}

export function auditSortLabel(
  field: Exclude<AuditListSortField, 'time'>,
  locale: ListSortLocale,
): Expression {
  const labels = sortLabels[locale];

  if (field === 'action') {
    return labelFor('$action', labels.actions, '$action');
  }
  if (field === 'actor') {
    return {
      $trim: {
        input: { $ifNull: ['$actor.displayName', labels.unknownActor] },
      },
    };
  }

  const roleCode = {
    $ifNull: [
      '$changes.roleCreated.name',
      '$changes.roleDeleted.name',
      '$changes.roleUpdated.name.after',
      null,
    ],
  };
  const roleNameFields =
    locale === 'vi'
      ? ['displayNameVi', 'displayName', 'displayNameEn']
      : ['displayNameEn', 'displayName', 'displayNameVi'];
  const roleNames = roleNameFields.flatMap((name) => [
    '$target.' + name,
    '$changes.roleCreated.' + name,
    '$changes.roleDeleted.' + name,
    '$changes.roleUpdated.' + name + '.after',
  ]);

  return {
    $trim: {
      input: {
        $cond: {
          if: { $eq: ['$target.type', 'user'] },
          then: { $ifNull: ['$target.displayName', labels.user] },
          else: labelFor(roleCode, labels.systemRoles, {
            $ifNull: [...roleNames, roleCode, labels.role],
          }),
        },
      },
    },
  };
}
