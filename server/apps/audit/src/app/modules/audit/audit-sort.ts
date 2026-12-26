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
    user: 'Tài khoản',
    target: 'Đối tượng',
    unknownActor: 'Không rõ người thực hiện',
    actorTypes: { guest: 'Khách chưa đăng nhập', system: 'Hệ thống' },
  },
  en: {
    systemRoles: { administrator: 'Administrator', client: 'Customer' },
    role: 'Role',
    user: 'Account',
    target: 'Target',
    unknownActor: 'Unknown person',
    actorTypes: { guest: 'Guest', system: 'System' },
  },
} satisfies Record<
  ListSortLocale,
  {
    systemRoles: Record<string, string>;
    role: string;
    user: string;
    target: string;
    unknownActor: string;
    actorTypes: Record<string, string>;
  }
>;

function auditDisplayValue(value: string, id: string): Expression {
  return {
    $let: {
      vars: { text: { $trim: { input: { $ifNull: [value, ''] } } } },
      in: {
        $cond: [
          { $in: ['$$text', ['', { $ifNull: [id, ''] }]] },
          null,
          '$$text',
        ],
      },
    },
  };
}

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
      $ifNull: [
        auditDisplayValue('$actor.displayName', '$actor.userId'),
        labelFor('$actor.type', labels.actorTypes, labels.unknownActor),
      ],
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

  const targetLabels = Object.fromEntries(
    Object.entries(AUDIT_ACTIONS).map(([action, entry]) => [
      action,
      entry.labels?.[entry.target]?.[locale] ??
        (entry.target === 'user' ? labels.user : labels.target),
    ]),
  );

  return {
    $cond: {
      if: { $eq: ['$target.type', 'role'] },
      then: labelFor(roleCode, labels.systemRoles, {
        $ifNull: [...roleNames, roleCode, labels.role],
      }),
      else: {
        $ifNull: [
          ...[...roleNameFields, 'code'].map((key) =>
            auditDisplayValue('$target.' + key, '$target.id'),
          ),
          labelFor('$action', targetLabels, labels.target),
        ],
      },
    },
  };
}
