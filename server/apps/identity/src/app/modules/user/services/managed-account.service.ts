import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type ClientSession, Types } from 'mongoose';

import { PERMISSION, ROLE } from '@common/constants/enum/role.enum';
import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import {
  ACCOUNT_BATCH_LIMIT,
  ACCOUNT_ID_PATTERN,
  INTERNAL_USER_LIST_SORT_FIELDS,
} from '@common/constants/identity-list-sort.constants';
import type {
  DeleteInternalUsersRequest,
  InternalUserTarget,
  ListInternalUsersRequest,
  ListStaffPermissionsRequest,
  SetAccountsStatusRequest,
  SetInternalUserRoleRequest,
  SetInternalUserStatusRequest,
  SetInternalUsersRoleRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import {
  auditUserDeleted,
  auditUserRoleChanged,
  auditUserStatusChanged,
} from '@identity/audit-outbox/mappers/audit-changes.mapper';
import {
  type AuditContext,
  type AuditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { AuthSessionRepository } from '@identity/auth/repositories/auth.repository';
import { normalizeListSort } from '@identity/common/list-sort.util';
import { effectiveAccountPermissions } from '@identity/role/role-permissions';
import { RoleService } from '@identity/role/services/role.service';
import { sortInternalUsers } from '@identity/user/internal-user-list';
import { internalUserProfileMapper } from '@identity/user/mappers/user-profile.mapper';
import {
  ManagedAccountRepository,
  type ManagedAccountRecord,
} from '@identity/user/repositories/managed-account.repository';
import { AccountWriteService } from '@identity/user/services/account-write.service';
import {
  type AccountAudience,
  requireAccessChange,
  requireAssignableRole,
} from '@identity/user/user-access';

function requireDistinctAccountIds(userIds: string[]) {
  if (
    !Array.isArray(userIds) ||
    !userIds.length ||
    userIds.length > ACCOUNT_BATCH_LIMIT ||
    new Set(userIds).size !== userIds.length ||
    userIds.some(
      (userId) =>
        typeof userId !== 'string' || !ACCOUNT_ID_PATTERN.test(userId),
    )
  ) {
    throw new BadRequestException('Expected distinct account IDs');
  }
}

@Injectable()
export class ManagedAccountService {
  constructor(
    private readonly writes: AccountWriteService,
    private readonly managedAccounts: ManagedAccountRepository,
    private readonly roles: RoleService,
    private readonly sessions: AuthSessionRepository,
    private readonly audit: AuditOutboxService,
  ) {}

  async list({ actorUserId, sort, userIds = [] }: ListInternalUsersRequest) {
    const order = normalizeListSort(sort, INTERNAL_USER_LIST_SORT_FIELDS);

    if (userIds.length) {
      requireDistinctAccountIds(userIds);
    }

    const users = userIds.length
      ? await this.managedAccounts.listByIds(userIds, 'internal')
      : await this.managedAccounts.list();
    const ordered = order ? sortInternalUsers(users, order) : users;

    return ordered.map((user) => internalUserProfileMapper(user, actorUserId));
  }

  async listStaffPermissions({
    userId,
    permissions,
  }: ListStaffPermissionsRequest) {
    const users = await this.managedAccounts.listActiveInternal(userId);
    const requested = new Set(permissions);

    return users.map(({ userId, role }) => ({
      administrator: role.name === ROLE.ADMINISTRATOR,
      userId,
      permissions: effectiveAccountPermissions(
        role.name,
        role.permissions ?? [],
      ).filter((code) => requested.has(code)),
    }));
  }

  async listActiveStaff(userId?: string | string[]) {
    const users = await this.managedAccounts.listActiveInternal(userId);

    return users
      .map(({ userId, fullName }) => ({ userId, name: fullName }))
      .sort((left, right) => left.name.localeCompare(right.name, 'vi'));
  }

  async listDepartureOperators(userId?: string) {
    if (userId !== undefined && !ACCOUNT_ID_PATTERN.test(userId)) {
      throw new BadRequestException('Invalid operator ID');
    }

    const staff = await this.managedAccounts.listActiveInternal(userId);

    return staff
      .filter(({ role }) => {
        const permissions = effectiveAccountPermissions(
          role.name,
          role.permissions ?? [],
        );

        return (
          permissions.includes(PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS) &&
          permissions.includes(PERMISSION.DEPARTURE_OPERATION_GET_ALL)
        );
      })
      .map(({ userId, fullName }) => ({ userId, name: fullName || userId }))
      .sort((left, right) => left.name.localeCompare(right.name, 'vi'));
  }

  async listCustomerSupportStaff() {
    const users = await this.managedAccounts.listActiveInternal();

    return users.map(({ userId, fullName }) => ({ userId, fullName }));
  }

  async get(
    { userId, actorUserId }: InternalUserTarget,
    audience: AccountAudience = 'internal',
  ) {
    return internalUserProfileMapper(
      await this.managedAccounts.getRequired(userId, audience),
      actorUserId,
    );
  }

  async setRole(input: SetInternalUserRoleRequest, processId: string) {
    if (input.roles.length !== 1 || !Types.ObjectId.isValid(input.roles[0])) {
      throw new BadRequestException('Exactly one valid role is required');
    }

    const [roleId] = input.roles;

    return this.writes.withCurrentRole(
      input.userId,
      async (current) => {
        requireAccessChange(current, input.actorUserId ?? '');
        const role = await this.roles.getById(roleId);

        if (current.role._id.equals(role._id)) {
          return internalUserProfileMapper(current, input.actorUserId);
        }

        requireAssignableRole(role);

        return this.writes.writeChange(
          current,
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            const targetRole = await this.roles.lockAssignableRole(
              role,
              session,
            );
            requireAssignableRole(targetRole);

            return this.managedAccounts.setRole(
              input.userId,
              current.role._id,
              targetRole._id,
              session,
            );
          },
          (before, after) =>
            auditUserRoleChanged(after, before.role, after.role),
        );
      },
      'internal',
      roleId,
    );
  }

  async setStatus(
    input: SetInternalUserStatusRequest,
    processId: string,
    audience: AccountAudience = 'internal',
  ) {
    return this.writes.withCurrentRole(
      input.userId,
      async (current) => {
        requireAccessChange(current, input.actorUserId ?? '');

        if ((current.status === 'locked') === input.locked) {
          return internalUserProfileMapper(current, input.actorUserId);
        }

        return this.writes.writeChange(
          current,
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            const result = await this.managedAccounts.setLocked(
              input.userId,
              current.role._id,
              input.locked,
              randomUUID(),
              session,
            );

            if (input.locked && result.matchedCount) {
              await this.sessions.deleteByProfileIds([current._id], session);
            }

            return result;
          },
          auditUserStatusChanged,
          audience,
        );
      },
      audience,
    );
  }

  setManyStatus(
    { userIds, actorUserId, locked }: SetAccountsStatusRequest,
    processId: string,
    audience: AccountAudience = 'internal',
  ) {
    if (typeof locked !== 'boolean') {
      throw new BadRequestException('Expected a lock status');
    }

    return this.writeBatch(
      userIds,
      { actorUserId, processId },
      audience,
      async (users, session) => {
        const changes = users.filter(
          (user) => (user.status === 'locked') !== locked,
        );
        const ids = changes.map(({ userId }) => userId);

        if (!ids.length) {
          return [];
        }

        const result = await this.managedAccounts.setManyLocked(
          ids,
          locked,
          randomUUID(),
          session,
        );
        this.requireBatchMatch(result.matchedCount, ids.length);

        if (locked) {
          await this.sessions.deleteByProfileIds(
            changes.map((user) => user._id),
            session,
          );
        }

        const updated = await this.findBatch(ids, audience, session);

        return changes.map((user) =>
          auditUserStatusChanged(
            user,
            this.requireBatchUser(updated, user.userId),
          ),
        );
      },
    );
  }

  setManyRoles(
    { userIds, actorUserId, roleId }: SetInternalUsersRoleRequest,
    processId: string,
  ) {
    if (!Types.ObjectId.isValid(roleId)) {
      throw new BadRequestException('Expected a valid role ID');
    }

    return this.writeBatch(
      userIds,
      { actorUserId, processId },
      'internal',
      async (users, session) => {
        const role = await this.roles.getById(roleId, session);
        requireAssignableRole(role);

        const changes = users.filter((user) => !user.role._id.equals(role._id));

        if (!changes.length) {
          return [];
        }

        const targetRole = await this.roles.lockAssignableRole(role, session);

        const result = await this.managedAccounts.setManyRoles(
          changes.map(({ userId }) => userId),
          targetRole._id,
          session,
        );
        this.requireBatchMatch(result.matchedCount, changes.length);

        return changes
          .map((user) => auditUserRoleChanged(user, user.role, targetRole))
          .filter((event) => event !== undefined);
      },
      roleId,
    );
  }

  deleteMany(
    { userIds, actorUserId }: DeleteInternalUsersRequest,
    processId: string,
  ) {
    return this.writeBatch(
      userIds,
      { actorUserId, processId },
      'internal',
      async (users, session) => {
        const result = await this.managedAccounts.softDeleteMany(
          userIds,
          actorUserId,
          randomUUID(),
          session,
        );
        this.requireBatchMatch(result.matchedCount, userIds.length);
        await this.sessions.deleteByProfileIds(
          users.map((user) => user._id),
          session,
        );

        return users.map(auditUserDeleted);
      },
    );
  }

  private async writeBatch(
    userIds: string[],
    context: AuditContext,
    audience: AccountAudience,
    write: (
      users: ManagedAccountRecord[],
      session: ClientSession,
    ) => Promise<AuditMutation[]>,
    nextRoleId?: string,
  ) {
    requireDistinctAccountIds(userIds);

    const current = await this.findBatch(userIds, audience);
    const roleIds = [...current.values()].map((user) => {
      requireAccessChange(user, context.actorUserId ?? '');

      return user.role._id.toHexString();
    });

    if (nextRoleId) {
      roleIds.push(nextRoleId);
    }

    return this.roles.withRoleLocks(roleIds, () =>
      this.audit.transactBatch(context, async (session) => {
        const latest = await this.findBatch(userIds, audience, session);
        const users = userIds.map((userId) => {
          const user = this.requireBatchUser(latest, userId);

          if (!current.get(userId)?.role._id.equals(user.role._id)) {
            throw new ConflictException(
              'Account changed. Reload and try again.',
            );
          }

          return user;
        });
        const events = await write(users, session);

        return { value: { updatedCount: events.length }, events };
      }),
    );
  }

  private async findBatch(
    userIds: string[],
    audience: AccountAudience,
    session?: ClientSession,
  ) {
    const users = await this.managedAccounts.listByIds(
      userIds,
      audience,
      session,
    );
    const results = new Map(users.map((user) => [user.userId, user]));

    if (results.size !== userIds.length) {
      throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
    }

    return results;
  }

  private requireBatchUser(
    users: Map<string, ManagedAccountRecord>,
    userId: string,
  ) {
    const user = users.get(userId);

    if (!user) {
      throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
    }

    return user;
  }

  private requireBatchMatch(matched: number, expected: number) {
    if (matched !== expected) {
      throw new ConflictException('Account changed. Reload and try again.');
    }
  }
}
