import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import { Role } from '@common/schemas/role.schema';
import {
  User,
  type UserModel,
  UserModelName,
} from '@common/schemas/user.schema';

@Injectable()
export class UserRepository {
  constructor(
    @InjectModel(UserModelName) private readonly userModel: UserModel,
  ) {}

  async create(data: Partial<User>, session: ClientSession): Promise<User> {
    const [user] = await this.userModel.create([data], { session });

    return user;
  }

  getById(id: string) {
    return this.userModel.findById(id).exec();
  }

  getByUserId(userId: string) {
    return this.userModel
      .findOne({ userId })
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  getByEmail(email: string) {
    return this.userModel.findOne({ email }).exec();
  }

  async getAuthProfileByEmail(email: string) {
    const exact = await this.userModel
      .findOne({ email })
      .collation({ locale: 'simple' })
      .select('+passwordHash')
      .populate<{ roles: Role[] }>('roles')
      .exec();

    if (exact || email === email.toLowerCase()) {
      return exact;
    }

    return this.userModel
      .findOne({
        email: email.toLowerCase(),
        emailVerifiedAt: { $exists: true },
      })
      .select('+passwordHash')
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  getAuthProfileById(profileId: Types.ObjectId) {
    return this.userModel
      .findById(profileId)
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  getAccessTarget(userId: string, session: ClientSession) {
    return this.userModel
      .findOne({ userId })
      .select('userId firstName lastName roles +initialAdministrator')
      .session(session)
      .populate({
        path: 'roles',
        select: 'name displayName displayNameVi displayNameEn',
        retainNullValues: true,
      })
      .lean<
        | (Pick<
            User,
            'userId' | 'firstName' | 'lastName' | 'initialAdministrator'
          > & {
            roles: (Role | null)[];
          })
        | null
      >()
      .exec();
  }

  setRoles(userId: string, roles: Types.ObjectId[], session: ClientSession) {
    return this.userModel
      .findOneAndUpdate(
        { userId, initialAdministrator: { $ne: true } },
        { $set: { roles } },
        { new: true, runValidators: true, session },
      )
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  async exists(email: string): Promise<boolean> {
    const result = await this.userModel.exists({ email }).exec();

    return !!result;
  }

  async existsInsensitive(email: string): Promise<boolean> {
    const result = await this.userModel
      .exists({ email })
      .collation({ locale: 'en', strength: 2 })
      .exec();

    return !!result;
  }
}
