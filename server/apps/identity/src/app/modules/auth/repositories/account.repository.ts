import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import type { Role } from '@common/schemas/role.schema';
import {
  UserModelName,
  type UserModel,
  type User,
} from '@common/schemas/user.schema';

export type NewAccount = Pick<
  User,
  'email' | 'googleSubject' | 'passwordHash'
> & {
  fullName: string;
  userId: string;
  roles: User['roles'];
  emailVerifiedAt: Date;
};

@Injectable()
export class AccountRepository {
  constructor(@InjectModel(UserModelName) private readonly users: UserModel) {}

  existingEmail(email: string, session?: ClientSession) {
    return this.users
      .exists({ email })
      .collation({ locale: 'en', strength: 2 })
      .session(session ?? null)
      .exec();
  }

  byGoogleSubject(googleSubject: string, session?: ClientSession) {
    return this.users
      .findOne({ googleSubject, deletedAt: null })
      .session(session ?? null)
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  linkRegisteredAccount(
    email: string,
    googleSubject: string,
    session?: ClientSession,
  ) {
    return this.users
      .findOneAndUpdate(
        {
          email,
          $or: [
            { emailVerifiedAt: { $type: 'date' } },
            ...(email.endsWith('@gmail.com')
              ? [{ initialAdministrator: true }]
              : []),
          ],
          passwordHash: { $type: 'string' },
          googleSubject: { $exists: false },
          lockedAt: null,
          deletedAt: null,
        },
        { $set: { googleSubject } },
        { returnDocument: 'after', collation: { locale: 'simple' }, session },
      )
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  async create(data: NewAccount, session?: ClientSession) {
    const user = await new this.users(data).save({ session });

    return user.populate<{ roles: Role[] }>({
      path: 'roles',
      options: { session },
    });
  }

  async replacePassword(
    profileId: string,
    version: string,
    passwordHash: string,
    session?: ClientSession,
  ) {
    const result = await this.users
      .updateOne(
        {
          _id: profileId,
          passwordHash: { $exists: true },
          credentialVersion: version || { $exists: false },
          lockedAt: null,
          deletedAt: null,
        },
        { $set: { passwordHash, credentialVersion: randomUUID() } },
        { session },
      )
      .exec();

    return result.modifiedCount === 1;
  }
}
