import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import { ROLE } from '@common/constants/enum/role.enum';
import { RoleSchema } from '@common/schemas/role.schema';
import type { AccountName } from '@common/utils/account-name.util';
import { MongoAuditDelivery } from '@common/audit-delivery/mongo';
import {
  type AuditOutboxModel,
  AuditOutboxModelName,
} from '@common/schemas/audit-outbox.schema';
import { type UserModel, UserModelName } from '@common/schemas/user.schema';

@Injectable()
export class AuditOutboxRepository extends MongoAuditDelivery {
  constructor(
    @InjectModel(AuditOutboxModelName)
    outbox: AuditOutboxModel,
    @InjectModel(UserModelName) private readonly users: UserModel,
  ) {
    super(outbox);
  }

  async getActor(userId: string, session: ClientSession) {
    const [actor] = await this.users
      .aggregate<AccountName & { type: 'staff' | 'customer' }>([
        { $match: { userId } },
        {
          $lookup: {
            from: RoleSchema.options.collection ?? 'role',
            localField: 'roles',
            foreignField: '_id',
            as: 'role',
          },
        },
        {
          $project: {
            fullName: 1,
            firstName: 1,
            lastName: 1,
            type: {
              $cond: [
                { $in: [ROLE.CLIENT, '$role.name'] },
                'customer',
                'staff',
              ],
            },
          },
        },
      ])
      .session(session)
      .exec();

    return actor;
  }
}
