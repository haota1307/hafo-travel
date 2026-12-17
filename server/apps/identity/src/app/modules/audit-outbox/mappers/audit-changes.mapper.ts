import type { RoleStatus } from '@common/constants/role-status.constants';
import type {
  AuditRoleReference,
  AuditRoleSnapshot,
  AuditRoleUpdate,
  AuditTextChange,
} from '@common/interfaces/grpc/audit/v1/audit';
import type { Role, RoleDisplayNames } from '@common/schemas/role.schema';
import {
  getAccountFullName,
  type AccountName,
} from '@common/utils/account-name.util';

import type { AuditMutation } from '@identity/audit-outbox/services/audit-outbox.service';
import type { ManagedAccountRecord } from '@identity/user/repositories/managed-account.repository';

type AuditAccount = AccountName & { userId: string };

type AuditRole = Pick<Role, '_id' | 'name'> & RoleDisplayNames;

export function auditAccountName(account: AccountName) {
  return getAccountFullName(account) || undefined;
}

export function auditRoleCreated(role: Role): AuditMutation {
  return {
    action: 'role.create',
    target: roleTarget(role),
    changes: { roleCreated: roleSnapshot(role) },
  };
}

export function auditRoleDeleted(role: Role): AuditMutation {
  return {
    action: 'role.delete',
    target: roleTarget(role),
    changes: { roleDeleted: roleSnapshot(role) },
  };
}

export function auditRoleStatusChanged(
  role: Role,
  status: RoleStatus,
): AuditMutation {
  return {
    action: 'role.update',
    target: roleTarget(role),
    changes: {
      roleUpdated: {
        status: {
          before: role.disabledAt ? 'disabled' : 'active',
          after: status,
        },
      },
    },
  };
}

export function auditRoleUpdated(
  before: Role,
  after: Role,
): AuditMutation | undefined {
  const beforePermissions = new Set(before.permissions ?? []);
  const afterPermissions = new Set(after.permissions ?? []);
  const added = [...afterPermissions].filter(
    (permission) => !beforePermissions.has(permission),
  );
  const removed = [...beforePermissions].filter(
    (permission) => !afterPermissions.has(permission),
  );
  const oldNames = roleNames(before);
  const newNames = roleNames(after);
  const roleUpdated: AuditRoleUpdate = {
    name: textChange(before.name, after.name),
    description: textChange(before.description ?? '', after.description ?? ''),
    displayName: textChange(oldNames.displayName, newNames.displayName),
    displayNameVi: textChange(oldNames.displayNameVi, newNames.displayNameVi),
    displayNameEn: textChange(oldNames.displayNameEn, newNames.displayNameEn),
    permissions:
      added.length || removed.length ? { added, removed } : undefined,
  };

  if (!Object.values(roleUpdated).some(Boolean)) {
    return;
  }

  return {
    action: 'role.update',
    target: roleTarget(after),
    changes: { roleUpdated },
  };
}

export function auditUserCreated(
  user: AuditAccount,
  role: AuditRole,
): AuditMutation {
  return {
    action: 'user.create',
    target: accountTarget(user),
    changes: { userCreated: roleReference(role) },
  };
}

export function auditUserRoleChanged(
  user: AuditAccount,
  before: AuditRole | null | undefined,
  after: AuditRole,
): AuditMutation | undefined {
  if (before?._id.equals(after._id)) {
    return;
  }

  return {
    action: 'user.assign_roles',
    target: accountTarget(user),
    changes: {
      userRolesAssigned: {
        before: before ? roleReference(before) : undefined,
        after: roleReference(after),
      },
    },
  };
}

export function auditUserUpdated(
  before: ManagedAccountRecord,
  after: ManagedAccountRecord,
): AuditMutation | undefined {
  const userUpdated = {
    fullName: textChange(getAccountFullName(before), getAccountFullName(after)),
    avatarChanged:
      before.avatar?.mediaId !== after.avatar?.mediaId || undefined,
    birthDateChanged: before.birthDate !== after.birthDate || undefined,
    phoneNumberChanged: before.phoneNumber !== after.phoneNumber || undefined,
    addressChanged: before.address !== after.address || undefined,
    supportStaff: textChange(before.supportStaffId, after.supportStaffId),
    supportStaffChanged:
      before.supportStaffId !== after.supportStaffId || undefined,
  };

  if (!Object.values(userUpdated).some(Boolean)) {
    return;
  }

  return {
    action: 'user.update',
    target: accountTarget(after),
    changes: { userUpdated },
  };
}

export function auditUserStatusChanged(
  before: ManagedAccountRecord,
  after: ManagedAccountRecord,
): AuditMutation {
  return {
    action: after.status === 'locked' ? 'user.lock' : 'user.unlock',
    target: accountTarget(after),
    changes: {
      userStatusChanged: { before: before.status, after: after.status },
    },
  };
}

export function accountTarget(user: AuditAccount) {
  return { type: 'user', id: user.userId, displayName: auditAccountName(user) };
}

export function auditUserDeleted(user: ManagedAccountRecord): AuditMutation {
  return {
    action: 'user.delete',
    target: accountTarget(user),
    changes: {
      userStatusChanged: { before: user.status, after: 'deleted' },
    },
  };
}

function roleTarget(role: AuditRole) {
  const names = roleNames(role);

  return {
    type: 'role',
    id: role._id.toHexString(),
    ...names,
    displayName: names.displayName ?? role.name,
  };
}

function roleReference(role: AuditRole): AuditRoleReference {
  return { id: role._id.toHexString(), name: role.name, ...roleNames(role) };
}

function roleSnapshot(role: Role): AuditRoleSnapshot {
  return {
    name: role.name,
    description: role.description ?? '',
    permissions: role.permissions ?? [],
    ...roleNames(role),
  };
}

function roleNames(role: RoleDisplayNames): RoleDisplayNames {
  return {
    displayName: role.displayName?.trim() || undefined,
    displayNameVi: role.displayNameVi?.trim() || undefined,
    displayNameEn: role.displayNameEn?.trim() || undefined,
  };
}

function textChange(
  before?: string,
  after?: string,
): AuditTextChange | undefined {
  return before === after ? undefined : { before, after };
}
