import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import { DASHBOARD_PERMISSIONS, ROLE } from '@common/constants/enum/role.enum';
import type { CustomerSupportStaff } from '@common/interfaces/grpc/identity/v1/identity';
import {
  type Role,
  type RoleDisplayNames,
  type RoleModel,
  RoleModelName,
} from '@common/schemas/role.schema';
import {
  type User,
  type UserModel,
  UserModelName,
} from '@common/schemas/user.schema';

import { accountFullNameExpression } from '@identity/user/repositories/account-name.expression';
import { accountStatusExpression } from '@identity/user/repositories/account-status.expression';
import { supportStaffLookup } from '@identity/user/repositories/support-staff.lookup';
import type { AccountAudience } from '@identity/user/user-access';

export type AccountProfile = Pick<
  User,
  'birthDate' | 'phoneNumber' | 'address' | 'avatar' | 'supportStaffId'
> & { fullName: string };

export type ManagedAccountRecord = AccountProfile &
  Pick<
    User,
    | '_id'
    | 'email'
    | 'createdAt'
    | 'updatedAt'
    | 'supportAssignmentRevision'
    | 'invitationDelivery'
    | 'invitationResendAt'
  > & {
    userId: string;
    role: Pick<Role, '_id' | 'name' | 'disabledAt'> &
      Partial<Pick<Role, 'permissions'>> &
      RoleDisplayNames;
    status: 'pending' | 'active' | 'locked';
    initialAdministrator: boolean;
    supportStaff?: CustomerSupportStaff;
  };

const pendingAccess = {
  deletedAt: null,
  lockedAt: null,
  passwordHash: { $in: [null, ''] },
  googleSubject: { $in: [null, ''] },
};

function lockUpdate(locked: boolean, version: string) {
  return locked
    ? {
        $set: {
          lockedAt: new Date(),
          credentialVersion: version,
        },
        $unset: { invitationVersion: 1 },
      }
    : { $unset: { lockedAt: 1 } };
}

@Injectable()
export class ManagedAccountRepository {
  constructor(
    @InjectModel(UserModelName) private readonly users: UserModel,
    @InjectModel(RoleModelName) private readonly roles: RoleModel,
  ) {}

  list(userId?: string) {
    return this.find(userId);
  }

  async listActiveInternal(
    userId?: string | string[],
    session?: ClientSession,
  ) {
    const users = await this.find(userId, session);

    return users.filter(
      (user) => user.status === 'active' && !user.role.disabledAt,
    );
  }

  listByIds(
    userIds: string[],
    audience: AccountAudience,
    session?: ClientSession,
  ) {
    return this.find(userIds, session, audience);
  }

  async getRequired(
    userId: string,
    audience: AccountAudience,
    session?: ClientSession,
  ) {
    const [user] = userId.trim()
      ? await this.find(userId, session, audience)
      : [];

    if (!user) {
      throw new NotFoundException(CODE_ERROR.USER_NOT_FOUND);
    }

    return user;
  }

  async updateProfile(
    userId: string,
    roleId: Types.ObjectId,
    profile: Partial<Omit<AccountProfile, 'avatar'>> & {
      avatar?: AccountProfile['avatar'] | null;
    },
    session: ClientSession,
  ) {
    const set: Partial<AccountProfile> = profile.avatar
      ? { avatar: profile.avatar }
      : {};
    const unset: Partial<Record<keyof AccountProfile, 1>> =
      profile.avatar === null ? { avatar: 1 } : {};

    if (profile.fullName !== undefined) {
      set.fullName = profile.fullName;
    }

    for (const field of [
      'birthDate',
      'phoneNumber',
      'address',
      'supportStaffId',
    ] as const) {
      const value = profile[field];

      if (value === '') {
        unset[field] = 1;
      } else if (value !== undefined) {
        set[field] = value;
      }
    }

    return this.users
      .updateOne(
        { userId, roles: [roleId], deletedAt: null },
        {
          $set: set,
          $unset: unset,
          ...(profile.supportStaffId !== undefined && {
            $inc: { supportAssignmentRevision: 1 },
          }),
        },
        { session },
      )
      .exec();
  }

  async setRole(
    userId: string,
    roleId: Types.ObjectId,
    next: Types.ObjectId,
    session: ClientSession,
  ) {
    return this.users
      .updateOne(
        {
          userId,
          roles: [roleId],
          deletedAt: null,
          initialAdministrator: { $ne: true },
        },
        { $set: { roles: [next] } },
        { runValidators: true, session },
      )
      .exec();
  }

  async setLocked(
    userId: string,
    roleId: Types.ObjectId,
    locked: boolean,
    version: string,
    session: ClientSession,
  ) {
    return this.users
      .updateOne(
        {
          userId,
          roles: [roleId],
          deletedAt: null,
          initialAdministrator: { $ne: true },
          lockedAt: locked ? null : { $type: 'date' },
        },
        lockUpdate(locked, version),
        { session },
      )
      .exec();
  }

  setManyLocked(
    userIds: string[],
    locked: boolean,
    version: string,
    session: ClientSession,
  ) {
    return this.users
      .updateMany(
        {
          userId: { $in: userIds },
          deletedAt: null,
          initialAdministrator: { $ne: true },
          lockedAt: locked ? null : { $type: 'date' },
        },
        lockUpdate(locked, version),
        { session },
      )
      .exec();
  }

  setManyRoles(
    userIds: string[],
    roleId: Types.ObjectId,
    session: ClientSession,
  ) {
    return this.users
      .updateMany(
        {
          userId: { $in: userIds },
          deletedAt: null,
          initialAdministrator: { $ne: true },
        },
        { $set: { roles: [roleId] } },
        { runValidators: true, session },
      )
      .exec();
  }

  softDeleteMany(
    userIds: string[],
    actorUserId: string,
    version: string,
    session: ClientSession,
  ) {
    return this.users
      .updateMany(
        {
          userId: { $in: userIds },
          deletedAt: null,
          initialAdministrator: { $ne: true },
        },
        {
          $set: {
            deletedAt: new Date(),
            deletedBy: actorUserId,
            credentialVersion: version,
          },
          $unset: { invitationVersion: 1 },
        },
        { session },
      )
      .exec();
  }

  queueInvitation(
    userId: string,
    roleId: Types.ObjectId,
    version: string,
    resendAt: Date,
    session: ClientSession,
  ) {
    return this.users
      .updateOne(
        { userId, roles: [roleId], ...pendingAccess },
        {
          $set: {
            invitationVersion: version,
            invitationDelivery: 'pending',
            invitationResendAt: resendAt,
          },
        },
        { session },
      )
      .exec();
  }

  async acceptInvitation(
    input: {
      userId: string;
      roleId: Types.ObjectId;
      invitationVersion: string;
      passwordHash: string;
    },
    session?: ClientSession,
  ) {
    const { userId, roleId, invitationVersion, passwordHash } = input;
    const result = await this.users
      .updateOne(
        { userId, roles: [roleId], invitationVersion, ...pendingAccess },
        {
          $set: { passwordHash, emailVerifiedAt: new Date() },
          $unset: {
            invitationVersion: 1,
            invitationDelivery: 1,
            invitationResendAt: 1,
          },
        },
        { session },
      )
      .exec();

    return result.modifiedCount === 1;
  }

  private find(
    userId?: string | string[],
    session?: ClientSession,
    audience: AccountAudience = 'internal',
  ) {
    return this.users
      .aggregate<ManagedAccountRecord>([
        {
          $match: {
            userId: Array.isArray(userId)
              ? { $in: userId }
              : (userId ?? { $type: 'string', $ne: '' }),
            deletedAt: null,
            roles: { $size: 1 },
          },
        },
        {
          $lookup: {
            from: this.roles.collection.name,
            localField: 'roles',
            foreignField: '_id',
            pipeline: [
              {
                $match: {
                  deletedAt: null,
                  ...(audience === 'customer'
                    ? { name: ROLE.CLIENT }
                    : {
                        name: { $ne: ROLE.CLIENT },
                        permissions: { $in: DASHBOARD_PERMISSIONS },
                      }),
                },
              },
              {
                $project: {
                  name: 1,
                  displayName: 1,
                  displayNameVi: 1,
                  displayNameEn: 1,
                  disabledAt: 1,
                  permissions: 1,
                },
              },
            ],
            as: 'role',
          },
        },
        { $unwind: '$role' },
        ...(audience === 'customer' && typeof userId === 'string'
          ? [supportStaffLookup(this.users.collection.name)]
          : []),
        {
          $project: {
            userId: 1,
            fullName: accountFullNameExpression,
            phoneNumber: 1,
            ...(typeof userId === 'string' && {
              birthDate: 1,
              address: 1,
              avatar: 1,
            }),
            ...(audience === 'customer' &&
              typeof userId === 'string' && {
                supportStaffId: 1,
                supportAssignmentRevision: 1,
                supportStaff: { $first: '$supportStaff' },
              }),
            email: 1,
            invitationDelivery: 1,
            invitationResendAt: 1,
            role: 1,
            createdAt: 1,
            updatedAt: 1,
            initialAdministrator: {
              $eq: [{ $ifNull: ['$initialAdministrator', false] }, true],
            },
            status: accountStatusExpression,
          },
        },
      ])
      .session(session ?? null)
      .exec();
  }
}
