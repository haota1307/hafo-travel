import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import { DASHBOARD_PERMISSIONS, ROLE } from '@common/constants/enum/role.enum';
import {
  type RoleDisplayNames,
  type RoleModel,
  RoleModelName,
} from '@common/schemas/role.schema';
import {
  type User,
  type UserModel,
  UserModelName,
} from '@common/schemas/user.schema';

import { accountStatusExpression } from '@identity/user/repositories/account-status.expression';
import type { AccountAudience } from '@identity/user/user-access';

export type AccountProfile = Pick<
  User,
  'firstName' | 'lastName' | 'birthDate' | 'phoneNumber' | 'address' | 'avatar'
>;

export type ManagedAccountRecord = AccountProfile &
  Pick<User, 'email' | 'createdAt' | 'updatedAt'> & {
    userId: string;
    role: { _id: Types.ObjectId; name: string } & RoleDisplayNames;
    status: 'pending' | 'active' | 'locked';
    initialAdministrator: boolean;
  };

const pendingAccess = {
  lockedAt: null,
  passwordHash: { $in: [null, ''] },
  googleSubject: { $in: [null, ''] },
};

@Injectable()
export class ManagedAccountRepository {
  constructor(
    @InjectModel(UserModelName) private readonly users: UserModel,
    @InjectModel(RoleModelName) private readonly roles: RoleModel,
  ) {}

  list(userId?: string) {
    return this.find(userId);
  }

  async get(
    userId: string,
    session?: ClientSession,
    audience: AccountAudience = 'internal',
  ) {
    const [user] = await this.find(userId, session, audience);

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

    for (const field of [
      'firstName',
      'lastName',
      'birthDate',
      'phoneNumber',
      'address',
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
        { userId, roles: [roleId] },
        { $set: set, $unset: unset },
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
        { userId, roles: [roleId], initialAdministrator: { $ne: true } },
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
    const user = {
      userId,
      roles: [roleId],
      initialAdministrator: { $ne: true },
    };

    if (locked) {
      return this.users
        .updateOne(
          { ...user, lockedAt: null },
          {
            $set: {
              lockedAt: new Date(),
              credentialVersion: version,
              accessVersion: version,
            },
            $unset: { invitationVersion: 1 },
          },
          { session },
        )
        .exec();
    }

    return this.users
      .updateOne(
        { ...user, lockedAt: { $type: 'date' } },
        { $unset: { lockedAt: 1 } },
        { session },
      )
      .exec();
  }

  async prepareInvitation(
    userId: string,
    roleId: Types.ObjectId,
    version: string,
  ) {
    const pending = { userId, roles: [roleId], ...pendingAccess };

    await this.users
      .updateOne(
        { ...pending, invitationVersion: null },
        { $set: { invitationVersion: version } },
      )
      .exec();

    return this.users
      .findOne(pending)
      .select('email +invitationVersion')
      .exec();
  }

  async acceptInvitation(input: {
    userId: string;
    roleId: Types.ObjectId;
    invitationVersion: string;
    passwordHash: string;
  }) {
    const { userId, roleId, invitationVersion, passwordHash } = input;
    const result = await this.users
      .updateOne(
        { userId, roles: [roleId], invitationVersion, ...pendingAccess },
        {
          $set: { passwordHash, emailVerifiedAt: new Date() },
          $unset: { invitationVersion: 1 },
        },
      )
      .exec();

    return result.modifiedCount === 1;
  }

  private find(
    userId?: string,
    session?: ClientSession,
    audience: AccountAudience = 'internal',
  ) {
    return this.users
      .aggregate<ManagedAccountRecord>([
        {
          $match: {
            userId: userId ?? { $type: 'string', $ne: '' },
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
                $match:
                  audience === 'customer'
                    ? { name: ROLE.CLIENT }
                    : {
                        name: { $ne: ROLE.CLIENT },
                        permissions: { $in: DASHBOARD_PERMISSIONS },
                      },
              },
              {
                $project: {
                  name: 1,
                  displayName: 1,
                  displayNameVi: 1,
                  displayNameEn: 1,
                },
              },
            ],
            as: 'role',
          },
        },
        { $unwind: '$role' },
        {
          $project: {
            _id: 0,
            userId: 1,
            firstName: { $ifNull: ['$firstName', ''] },
            lastName: { $ifNull: ['$lastName', ''] },
            ...(userId && {
              birthDate: 1,
              phoneNumber: 1,
              address: 1,
              avatar: 1,
            }),
            email: 1,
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
