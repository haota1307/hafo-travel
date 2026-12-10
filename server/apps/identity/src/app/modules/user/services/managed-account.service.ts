import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
  type OnModuleInit,
  NotFoundException,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import { requestGrpcData, type GrpcCallContext } from '@common/utils/rpc.util';
import { isEmail, isDateString } from 'class-validator';
import { type ClientSession, Types } from 'mongoose';

import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import { DASHBOARD_PERMISSIONS } from '@common/constants/enum/role.enum';
import {
  ACCOUNT_BATCH_LIMIT,
  ACCOUNT_ID_PATTERN,
  INTERNAL_USER_LIST_SORT_FIELDS,
} from '@common/constants/identity-list-sort.constants';
import type {
  DeleteInternalUsersRequest,
  InternalUserTarget,
  InviteInternalUserRequest,
  InviteCustomerRequest,
  ListInternalUsersRequest,
  SetAccountsStatusRequest,
  SetInternalUserRoleRequest,
  SetInternalUserStatusRequest,
  SetInternalUsersRoleRequest,
  UpdateCustomerRequest,
  UpdateInternalUserRequest,
} from '@common/interfaces/grpc/identity/v1/identity';
import type { Role } from '@common/schemas/role.schema';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';
import { KeyedWriteQueue } from '@common/utils/keyed-write-queue.util';
import { normalizeListSort } from '@common/utils/list-sort.util';

import {
  auditUserCreated,
  auditUserDeleted,
  auditUserRoleChanged,
  auditUserStatusChanged,
  auditUserUpdated,
} from '@identity/audit-outbox/mappers/audit-changes.mapper';
import {
  type AuditContext,
  type AuditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { AuthSessionRepository } from '@identity/auth/repositories/auth.repository';
import { RoleService } from '@identity/role/services/role.service';
import { sortInternalUsers } from '@identity/user/internal-user-list';
import { internalUserProfileMapper } from '@identity/user/mappers/user-profile.mapper';
import {
  ManagedAccountRepository,
  type ManagedAccountRecord,
} from '@identity/user/repositories/managed-account.repository';
import { UserRepository } from '@identity/user/repositories/user.repository';
import {
  type AccountAudience,
  requireAccessChange,
} from '@identity/user/user-access';

export type AccountInvitation =
  | { audience: 'customer'; request: InviteCustomerRequest }
  | { audience: 'internal'; request: InviteInternalUserRequest };

@Injectable()
export class ManagedAccountService implements OnModuleInit {
  private media: MediaServiceClient;
  private readonly customerWrites = new KeyedWriteQueue();

  constructor(
    private readonly managedAccounts: ManagedAccountRepository,
    private readonly users: UserRepository,
    private readonly roles: RoleService,
    private readonly sessions: AuthSessionRepository,
    private readonly audit: AuditOutboxService,
    @Inject(GRPC_SERVICES.MEDIA_SERVICE)
    private readonly mediaClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.media =
      this.mediaClient.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  async list({ actorUserId, sort }: ListInternalUsersRequest) {
    const order = normalizeListSort(sort, INTERNAL_USER_LIST_SORT_FIELDS);
    const users = await this.managedAccounts.list();
    const ordered = order ? sortInternalUsers(users, order) : users;

    return ordered.map((user) => internalUserProfileMapper(user, actorUserId));
  }

  async listInquiryOwners(userId?: string) {
    const users = await this.managedAccounts.listActiveInternal(userId);

    return users
      .map(({ userId, lastName, firstName }) => ({
        userId,
        name: [lastName, firstName].filter(Boolean).join(' '),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'vi'));
  }

  async listCustomerSupportStaff() {
    const users = await this.managedAccounts.listActiveInternal();

    return users.map(({ userId, firstName, lastName }) => ({
      userId,
      firstName,
      lastName,
    }));
  }

  async get(
    { userId, actorUserId }: InternalUserTarget,
    audience: AccountAudience = 'internal',
  ) {
    return internalUserProfileMapper(
      await this.find(userId, audience),
      actorUserId,
    );
  }

  async createInvitation(invitation: AccountInvitation, processId?: string) {
    const input = invitation.request;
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
      const create = (roles: [Types.ObjectId], role: Role) => {
        return this.audit.transact(
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            const currentRole = await this.roles.lockAssignableRole(
              role,
              session,
            );

            if (invitation.audience === 'internal') {
              this.requireAssignableRole(currentRole);
            }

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
                _id: user._id,
                email,
                userId,
                role: currentRole,
                status: 'pending',
                initialAdministrator: false,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
              },
              input.actorUserId,
            );

            return {
              value: profile,
              event: auditUserCreated({ ...name, userId }, currentRole),
            };
          },
        );
      };

      const user =
        invitation.audience === 'customer'
          ? await this.roles.withClientRoleAssignment(create)
          : await this.roles.withRoleAssignment(
              invitation.request.roles,
              create,
            );

      return { user, invitationVersion };
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new ConflictException(CODE_ERROR.USER_ALREADY_EXISTS);
      }

      throw error;
    }
  }

  async prepareInvitation(
    target: InternalUserTarget,
    audience: AccountAudience = 'internal',
  ) {
    return this.withCurrentRole(
      target.userId,
      async (current) => {
        const pending = await this.managedAccounts.prepareInvitation(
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
          user: await this.get(target, audience),
          invitationVersion: pending.invitationVersion,
        };
      },
      audience,
    );
  }

  async acceptInvitation(
    userId: string,
    invitationVersion: string,
    passwordHash: string,
    audience: AccountAudience = 'internal',
  ) {
    try {
      return await this.withCurrentRole(
        userId,
        (user) =>
          this.managedAccounts.acceptInvitation({
            userId,
            roleId: user.role._id,
            invitationVersion,
            passwordHash,
          }),
        audience,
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

  async updateProfile(
    input: UpdateInternalUserRequest &
      Pick<UpdateCustomerRequest, 'supportStaffId'>,
    context: GrpcCallContext,
    audience: AccountAudience = 'internal',
  ) {
    const { processId } = context;
    const { birthDate, supportStaffId } = input;
    const firstName = input.firstName?.trim();
    const lastName = input.lastName?.trim();
    const phoneNumber = input.phoneNumber?.trim();
    const address = input.address?.trim();

    if (input.avatarMediaId !== undefined && audience !== 'internal') {
      throw new BadRequestException('Expected an internal profile');
    }
    if (
      supportStaffId !== undefined &&
      (audience !== 'customer' ||
        (supportStaffId !== '' && !ACCOUNT_ID_PATTERN.test(supportStaffId)))
    ) {
      throw new BadRequestException('Invalid support staff ID');
    }

    const avatar = input.avatarMediaId
      ? await requestGrpcData(
          this.media.confirmUpload,
          { mediaId: input.avatarMediaId, actorUserId: input.actorUserId },
          context,
        )
      : undefined;

    if (avatar && !['jpg', 'png', 'webp'].includes(avatar.format)) {
      throw new BadRequestException('Unsupported avatar format');
    }

    const profile = {
      firstName,
      lastName,
      birthDate,
      phoneNumber,
      address,
      supportStaffId,
      avatar: input.avatarMediaId === '' ? null : avatar,
    };

    if (Object.values(profile).every((value) => value === undefined)) {
      throw new BadRequestException('Expected a profile field');
    }
    if (
      [firstName, lastName].some(
        (name) => name !== undefined && (!name || name.length > 100),
      )
    ) {
      throw new BadRequestException('Invalid account name');
    }
    if (
      birthDate &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
        !isDateString(birthDate, { strict: true }) ||
        birthDate >
          new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
          }).format(new Date()))
    ) {
      throw new BadRequestException('Invalid birth date');
    }
    if (
      phoneNumber &&
      (phoneNumber.length > 32 ||
        !/^\+?[\d ().-]+$/.test(phoneNumber) ||
        !/^\d{7,15}$/.test(phoneNumber.replace(/\D/g, '')))
    ) {
      throw new BadRequestException('Invalid phone number');
    }
    if (address && address.length > 500) {
      throw new BadRequestException('Invalid address');
    }

    return this.withCurrentRole(
      input.userId,
      (current) =>
        this.writeChange(
          current,
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            if (supportStaffId) {
              const [staff] = await this.managedAccounts.listActiveInternal(
                supportStaffId,
                session,
              );

              if (!staff) {
                throw new ConflictException(
                  CODE_ERROR.CUSTOMER_SUPPORT_STAFF_UNAVAILABLE,
                );
              }
            }

            return this.managedAccounts.updateProfile(
              current.userId,
              current.role._id,
              profile,
              session,
            );
          },
          auditUserUpdated,
          audience,
        ),
      audience,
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

        if (current.role._id.equals(role._id)) {
          return internalUserProfileMapper(current, input.actorUserId);
        }

        this.requireAssignableRole(role);

        return this.writeChange(
          current,
          { actorUserId: input.actorUserId, processId },
          async (session) => {
            const targetRole = await this.roles.lockAssignableRole(
              role,
              session,
            );
            this.requireAssignableRole(targetRole);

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
    return this.withCurrentRole(
      input.userId,
      async (current) => {
        requireAccessChange(current, input.actorUserId ?? '');

        if ((current.status === 'locked') === input.locked) {
          return internalUserProfileMapper(current, input.actorUserId);
        }

        return this.writeChange(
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
        this.requireAssignableRole(role);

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

  private writeChange(
    current: ManagedAccountRecord,
    context: AuditContext,
    write: (session: ClientSession) => Promise<{ matchedCount: number }>,
    event: (
      before: ManagedAccountRecord,
      after: ManagedAccountRecord,
    ) => AuditMutation | undefined,
    audience: AccountAudience = 'internal',
  ) {
    return this.audit.transact(context, async (session) => {
      const before = await this.find(current.userId, audience, session);

      if (!before.role._id.equals(current.role._id)) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      const result = await write(session);

      if (!result.matchedCount) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      const after = await this.find(current.userId, audience, session);

      return {
        value: internalUserProfileMapper(after, context.actorUserId ?? ''),
        event: event(before, after),
      };
    });
  }

  private async find(
    userId: string,
    audience: AccountAudience,
    session?: ClientSession,
  ) {
    const user = userId.trim()
      ? await this.managedAccounts.get(userId, session, audience)
      : undefined;

    if (!user) {
      throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
    }

    return user;
  }

  private async withCurrentRole<T>(
    userId: string,
    operation: (user: ManagedAccountRecord) => Promise<T>,
    audience: AccountAudience = 'internal',
    additionalRoleId?: string,
  ) {
    if (audience === 'customer') {
      return this.customerWrites.run(userId, async () => {
        const current = await this.find(userId, audience);

        return operation(current);
      });
    }

    const current = await this.find(userId, audience);
    const roleIds = [current.role._id.toHexString()];

    if (additionalRoleId) {
      roleIds.push(additionalRoleId);
    }

    return this.roles.withRoleLocks(roleIds, async () => {
      const user = await this.find(userId, audience);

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

  private requireAssignableRole(role: Role) {
    if (role.disabledAt) {
      throw new ConflictException('The role is disabled');
    }

    this.requireDashboardRole(role.permissions);
  }
}
