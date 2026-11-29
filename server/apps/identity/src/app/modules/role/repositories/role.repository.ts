import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import type { PERMISSION } from '@common/constants/enum/role.enum';
import {
  Role,
  type RoleDisplayNames,
  type RoleModel,
  RoleModelName,
} from '@common/schemas/role.schema';
import { type UserModel, UserModelName } from '@common/schemas/user.schema';

export type RoleInput = Pick<Role, 'name' | 'description' | 'permissions'> &
  RoleDisplayNames;

@Injectable()
export class RoleRepository {
  constructor(
    @InjectModel(RoleModelName) private readonly roleModel: RoleModel,
    @InjectModel(UserModelName) private readonly userModel: UserModel,
  ) {}

  getAll() {
    return this.roleModel.find().exec();
  }

  getById(id: string, session?: ClientSession) {
    return this.roleModel
      .findById(id)
      .session(session ?? null)
      .exec();
  }

  getByName(name: string) {
    return this.roleModel.findOne({ name }).exec();
  }

  async create(data: RoleInput, session: ClientSession) {
    const [role] = await this.roleModel.create([data], { session });

    return role;
  }

  update(
    id: string,
    data: Partial<RoleInput>,
    currentPermissions?: PERMISSION[],
    session?: ClientSession,
  ) {
    const filter =
      currentPermissions?.length === 0
        ? { $or: [{ permissions: [] }, { permissions: null }] }
        : { permissions: currentPermissions };

    return this.roleModel
      .findOneAndUpdate(
        { _id: id, ...(currentPermissions && filter) },
        { $set: data },
        { new: true, runValidators: true, session },
      )
      .exec();
  }

  delete(id: string, session: ClientSession) {
    return this.roleModel.findByIdAndDelete(id, { session }).exec();
  }

  async isAssigned(id: string): Promise<boolean> {
    const user = await this.userModel.exists({ roles: id }).exec();

    return Boolean(user);
  }

  getMemberCounts(roleIds: Types.ObjectId[]) {
    const filter = { roles: { $in: roleIds } };

    return this.userModel
      .aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: filter },
        { $unwind: '$roles' },
        { $match: filter },
        { $group: { _id: { role: '$roles', user: '$_id' } } },
        { $group: { _id: '$_id.role', count: { $sum: 1 } } },
      ])
      .exec();
  }
}
