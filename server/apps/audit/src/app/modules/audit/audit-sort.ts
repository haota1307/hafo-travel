import type { Expression } from 'mongoose';

import {
  AUDIT_ACTIONS,
  type AuditListSortField,
} from '@common/constants/audit.constants';
import type { ListSortLocale } from '@common/constants/identity-list-sort.constants';

const sortLabels = {
  vi: {
    systemRoles: { administrator: 'Quản trị viên', client: 'Khách hàng' },
    role: 'Vai trò',
    unknownActor: 'Không rõ người thực hiện',
    actorTypes: { guest: 'Khách chưa đăng nhập', system: 'Hệ thống' },
  },
  en: {
    systemRoles: { administrator: 'Administrator', client: 'Customer' },
    role: 'Role',
    unknownActor: 'Unknown person',
    actorTypes: { guest: 'Guest', system: 'System' },
  },
} satisfies Record<
  ListSortLocale,
  {
    systemRoles: Record<string, string>;
    role: string;
    unknownActor: string;
    actorTypes: Record<string, string>;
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
    return labelFor(
      '$action',
      Object.fromEntries(
        Object.entries(AUDIT_ACTIONS).map(([key, entry]) => [
          key,
          entry[locale],
        ]),
      ),
      '$action',
    );
  }
  if (field === 'actor') {
    return {
      $trim: {
        input: {
          $ifNull: [
            '$actor.displayName',
            labelFor('$actor.type', labels.actorTypes, {
              $ifNull: ['$actor.userId', labels.unknownActor],
            }),
          ],
        },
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
          if: { $ne: ['$target.type', 'role'] },
          then: {
            $ifNull: [
              '$target.' +
                (locale === 'vi' ? 'displayNameVi' : 'displayNameEn'),
              '$target.displayName',
              '$target.displayNameVi',
              '$target.displayNameEn',
              '$target.code',
              '$target.id',
            ],
          },
          else: labelFor(roleCode, labels.systemRoles, {
            $ifNull: [...roleNames, roleCode, labels.role],
          }),
        },
      },
    },
  };
}
