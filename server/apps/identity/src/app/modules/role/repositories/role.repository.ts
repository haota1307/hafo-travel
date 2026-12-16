import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import { PERMISSION } from '@common/constants/enum/role.enum';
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
    return this.roleModel.find({ deletedAt: null }).exec();
  }

  getById(id: string, session?: ClientSession) {
    return this.roleModel
      .findOne({ _id: id, deletedAt: null })
      .session(session ?? null)
      .exec();
  }

  getByIds(ids: string[], session: ClientSession) {
    return this.roleModel
      .find({ _id: { $in: ids }, deletedAt: null })
      .session(session)
      .exec();
  }

  getActiveByName(name: string) {
    return this.roleModel
      .findOne({ name, deletedAt: null, disabledAt: null })
      .exec();
  }

  lockAssignment(id: Types.ObjectId, session: ClientSession) {
    return this.roleModel
      .findOneAndUpdate(
        { _id: id, deletedAt: null, disabledAt: null },
        { $inc: { assignmentRevision: 1 } },
        { new: true, session, timestamps: false },
      )
      .exec();
  }

  async create(data: RoleInput, session: ClientSession) {
    const [role] = await this.roleModel.create([data], { session });

    return role;
  }

  async update(
    id: string,
    data: Partial<RoleInput>,
    currentPermissions: PERMISSION[] | undefined,
    session: ClientSession,
  ) {
    const { permissions, ...info } = data;
    const filter = { _id: id, deletedAt: null };
    const options = { new: true, runValidators: true, session };

    const expected =
      currentPermissions?.length === 0
        ? { $or: [{ permissions: [] }, { permissions: null }] }
        : { permissions: currentPermissions };
    const match = { ...filter, ...(currentPermissions && expected) };
    const catalog = new Set(Object.values(PERMISSION));

    if (
      !permissions ||
      !currentPermissions ||
      currentPermissions.every((code) => catalog.has(code))
    ) {
      return this.roleModel
        .findOneAndUpdate(match, { $set: data }, options)
        .exec();
    }

    const grant = permissions.filter(
      (code) => !currentPermissions.includes(code),
    );
    const revoke = currentPermissions.filter(
      (code) => !permissions.includes(code),
    );

    if (revoke.length > 0) {
      const updated = await this.roleModel
        .findOneAndUpdate(
          match,
          { $set: info, $pullAll: { permissions: revoke } },
          options,
        )
        .exec();

      if (!updated || grant.length === 0) {
        return updated;
      }
    }

    return this.roleModel
      .findOneAndUpdate(
        revoke.length ? filter : match,
        {
          ...(!revoke.length && { $set: info }),
          $addToSet: { permissions: { $each: grant } },
        },
        options,
      )
      .exec();
  }

  setDisabledAt(
    ids: Types.ObjectId[],
    disabledAt: Date | null,
    session: ClientSession,
  ) {
    return this.roleModel
      .updateMany(
        { _id: { $in: ids }, deletedAt: null },
        { $set: { disabledAt } },
        { session },
      )
      .exec();
  }

  softDelete(
    id: string,
    deletedBy: string | undefined,
    session: ClientSession,
  ) {
    return this.roleModel
      .updateOne(
        { _id: id, deletedAt: null },
        { $set: { deletedAt: new Date(), deletedBy } },
        { session },
      )
      .exec();
  }

  async isAssigned(id: string, session: ClientSession): Promise<boolean> {
    const user = await this.userModel
      .exists({ roles: id, deletedAt: null })
      .session(session)
      .exec();

    return Boolean(user);
  }

  getMemberCounts(roleIds: Types.ObjectId[]) {
    const filter = { roles: { $in: roleIds } };

    return this.userModel
      .aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { ...filter, deletedAt: null } },
        { $unwind: '$roles' },
        { $match: filter },
        { $group: { _id: { role: '$roles', user: '$_id' } } },
        { $group: { _id: '$_id.role', count: { $sum: 1 } } },
      ])
      .exec();
  }
}
