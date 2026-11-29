import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isEmail } from 'class-validator';
import { type ClientSession, Types } from 'mongoose';

import { AuthorizationCache } from '@common/configuration/authorization-cache.config';
import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import { DASHBOARD_PERMISSIONS } from '@common/constants/enum/role.enum';
import { INTERNAL_USER_LIST_SORT_FIELDS } from '@common/constants/identity-list-sort.constants';
import type {
  InternalUserTarget,
  InviteInternalUserRequest,
  ListInternalUsersRequest,
  SetInternalUserRoleRequest,
  SetInternalUserStatusRequest,
  UpdateInternalUserRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import {
  auditUserCreated,
  auditUserRoleChanged,
  auditUserStatusChanged,
  auditUserUpdated,
} from '@identity/audit-outbox/mappers/audit-changes.mapper';
import {
  type AuditContext,
  type AuditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { normalizeListSort } from '@identity/list-sort';
import { RoleService } from '@identity/role/services/role.service';
import { sortInternalUsers } from '@identity/user/internal-user-list';
import { internalUserProfileMapper } from '@identity/user/mappers/user-profile.mapper';
import {
  InternalUserRepository,
  type InternalUserRecord,
} from '@identity/user/repositories/internal-user.repository';
import { UserRepository } from '@identity/user/repositories/user.repository';
import { requireAccessChange } from '@identity/user/user-access';

@Injectable()
export class InternalUserService {
  constructor(
    private readonly internalUsers: InternalUserRepository,
    private readonly users: UserRepository,
    private readonly roles: RoleService,
    private readonly cache: AuthorizationCache,
    private readonly audit: AuditOutboxService,
  ) {}

  async list({ actorUserId, sort }: ListInternalUsersRequest) {
    const order = normalizeListSort(sort, INTERNAL_USER_LIST_SORT_FIELDS);
    const users = await this.internalUsers.list();
    const ordered = order ? sortInternalUsers(users, order) : users;

    return ordered.map((user) => internalUserProfileMapper(user, actorUserId));
  }

  async get({ userId, actorUserId }: InternalUserTarget) {
    return internalUserProfileMapper(await this.find(userId), actorUserId);
  }

  async createInvitation(input: InviteInternalUserRequest, processId?: string) {
    const name = this.validateName(input);
    const email = input.email.trim().toLowerCase();

    if (!isEmail(email) || email.length > 254) {
      throw new BadRequestException('Invalid email');
    }
    if (await this.users.existsInsensitive(email)) {
      throw new ConflictException(CODE_ERROR.USER_ALREADY_EXISTS);
    }

    const userId = randomUUID();
    const invitationVersion = randomUUID();

    try {
      const user = await this.roles.withRoleAssignment(
        input.roles,
        (roles, role) => {
          this.requireDashboardRole(role.permissions);

          return this.audit.transact(
            { actorUserId: input.actorUserId, processId },
            async (session) => {
              const user = await this.users.create(
                {
                  ...name,
                  email,
                  userId,
                  roles,
                  invitationVersion,
                },
                session,
              );
              const profile = internalUserProfileMapper(
                {
                  ...name,
                  email,
                  userId,
                  role,
                  status: 'pending',
                  initialAdministrator: false,
                  createdAt: user.createdAt,
                  updatedAt: user.updatedAt,
                },
                input.actorUserId,
              );

              return {
                value: profile,
                event: auditUserCreated({ ...name, userId }, role),
              };
            },
          );
        },
      );

      return { user, invitationVersion };
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException(CODE_ERROR.USER_ALREADY_EXISTS);
      }

      throw error;
    }
  }

  async prepareInvitation(target: InternalUserTarget) {
    return this.withCurrentRole(target.userId, async (current) => {
      const pending = await this.internalUsers.prepareInvitation(
        current.userId,
        current.role._id,
        randomUUID(),
      );

      if (!pending?.invitationVersion) {
        throw new ConflictException(
          'An invitation requires an unlocked account without a sign-in method',
        );
      }

      return {
        user: await this.get(target),
        invitationVersion: pending.invitationVersion,
      };
    });
  }

  async acceptInvitation(
    userId: string,
    invitationVersion: string,
    passwordHash: string,
  ) {
    try {
      return await this.withCurrentRole(userId, (user) =>
        this.internalUsers.acceptInvitation({
          userId,
          roleId: user.role._id,
          invitationVersion,
          passwordHash,
        }),
      );
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      ) {
        return false;
      }

      throw error;
    }
  }

  async updateName(input: UpdateInternalUserRequest, processId: string) {
    const name = this.validateName(input);

    return this.withCurrentRole(input.userId, (current) =>
      this.writeChange(
        current,
        { actorUserId: input.actorUserId, processId },
        (session) =>
          this.internalUsers.updateName(
            current.userId,
            current.role._id,
            name,
            session,
          ),
        auditUserUpdated,
      ),
    );
  }

  async setRole(input: SetInternalUserRoleRequest, processId: string) {
    if (input.roles.length !== 1 || !Types.ObjectId.isValid(input.roles[0])) {
      throw new BadRequestException('Exactly one valid role is required');
    }

    const [roleId] = input.roles;

    return this.withCurrentRole(
      input.userId,
      async (current) => {
        requireAccessChange(current, input.actorUserId ?? '');
        const role = await this.roles.getById(roleId);
        this.requireDashboardRole(role.permissions);

        if (current.role._id.equals(role._id)) {
          return internalUserProfileMapper(current, input.actorUserId);
        }

        return this.cache.change(this.cache.userKey(input.userId), () =>
          this.writeChange(
            current,
            { actorUserId: input.actorUserId, processId },
            (session) =>
              this.internalUsers.setRole(
                input.userId,
                current.role._id,
                role._id,
                session,
              ),
            (before, after) =>
              auditUserRoleChanged(after, before.role, after.role),
          ),
        );
      },
      roleId,
    );
  }

  async setStatus(input: SetInternalUserStatusRequest, processId: string) {
    return this.withCurrentRole(input.userId, async (current) => {
      requireAccessChange(current, input.actorUserId ?? '');

      if ((current.status === 'locked') === input.locked) {
        return internalUserProfileMapper(current, input.actorUserId);
      }

      return this.cache.change(this.cache.userKey(input.userId), () =>
        this.writeChange(
          current,
          { actorUserId: input.actorUserId, processId },
          (session) =>
            this.internalUsers.setLocked(
              input.userId,
              current.role._id,
              input.locked,
              randomUUID(),
              session,
            ),
          auditUserStatusChanged,
        ),
      );
    });
  }

  private writeChange(
    current: InternalUserRecord,
    context: AuditContext,
    write: (session: ClientSession) => Promise<{ matchedCount: number }>,
    event: (
      before: InternalUserRecord,
      after: InternalUserRecord,
    ) => AuditMutation | undefined,
  ) {
    return this.audit.transact(context, async (session) => {
      const before = await this.find(current.userId, session);

      if (!before.role._id.equals(current.role._id)) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      const result = await write(session);

      if (!result.matchedCount) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      const after = await this.find(current.userId, session);

      return {
        value: internalUserProfileMapper(after, context.actorUserId ?? ''),
        event: event(before, after),
      };
    });
  }

  private async find(userId: string, session?: ClientSession) {
    const user = userId.trim()
      ? await this.internalUsers.get(userId, session)
      : undefined;

    if (!user) {
      throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
    }

    return user;
  }

  private async withCurrentRole<T>(
    userId: string,
    operation: (user: InternalUserRecord) => Promise<T>,
    additionalRoleId?: string,
  ) {
    const current = await this.find(userId);
    const roleIds = [current.role._id.toHexString()];

    if (additionalRoleId) {
      roleIds.push(additionalRoleId);
    }

    return this.roles.withRoleLocks(roleIds, async () => {
      const user = await this.find(userId);

      if (!current.role._id.equals(user.role._id)) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      return operation(user);
    });
  }

  private validateName(input: { firstName: string; lastName: string }) {
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();

    if (
      !firstName ||
      !lastName ||
      firstName.length > 100 ||
      lastName.length > 100
    ) {
      throw new BadRequestException('Invalid account name');
    }

    return { firstName, lastName };
  }

  private requireDashboardRole(permissions: typeof DASHBOARD_PERMISSIONS) {
    if (
      !permissions.some((permission) =>
        DASHBOARD_PERMISSIONS.includes(permission),
      )
    ) {
      throw new BadRequestException(
        'The role must grant access to a dashboard page',
      );
    }
  }
}
