import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import {
  type AuthSession,
  type AuthSessionModel,
  AuthSessionModelName,
} from '@common/schemas/auth-session.schema';
import { UserModelName, type UserWithRoles } from '@common/schemas/user.schema';

const CONCURRENT_LOGOUT_WINDOW_MS = 30_000;

@Injectable()
export class AuthSessionRepository {
  constructor(
    @InjectModel(AuthSessionModelName)
    private readonly sessionModel: AuthSessionModel,
  ) {}

  create(
    session: Pick<
      AuthSession,
      'profileId' | 'refreshHash' | 'refreshExpiresAt' | 'credentialVersion'
    >,
    transaction: ClientSession,
  ) {
    return new this.sessionModel(session).save({ session: transaction });
  }

  getByRefreshHash(refreshHash: string, now: Date) {
    return this.sessionModel
      .findOne({ refreshHash, refreshExpiresAt: { $gt: now } })
      .select('profileId refreshExpiresAt credentialVersion')
      .exec();
  }

  async rotate(
    id: Types.ObjectId,
    refreshHash: string,
    nextRefreshHash: string,
    now: Date,
  ) {
    const previousRefreshValidUntil = new Date(
      now.getTime() + CONCURRENT_LOGOUT_WINDOW_MS,
    );
    const result = await this.sessionModel
      .updateOne(
        { _id: id, refreshHash, refreshExpiresAt: { $gt: now } },
        {
          $set: {
            refreshHash: nextRefreshHash,
            previousRefreshHash: refreshHash,
            previousRefreshValidUntil,
          },
        },
      )
      .exec();

    return result.modifiedCount === 1;
  }

  deleteByRefreshHash(refreshHash: string, now: Date, session: ClientSession) {
    return this.sessionModel
      .findOneAndDelete(
        {
          refreshExpiresAt: { $gt: now },
          $or: [
            { refreshHash },
            {
              previousRefreshHash: refreshHash,
              previousRefreshValidUntil: { $gt: now },
            },
          ],
        },
        { session },
      )
      .select('profileId')
      .populate<{ profileId: UserWithRoles | null }>({
        path: 'profileId',
        model: UserModelName,
        select: 'userId roles fullName firstName lastName',
        populate: { path: 'roles', select: 'name' },
      })
      .exec();
  }

  deleteByProfileIds(ids: Types.ObjectId[], session: ClientSession) {
    return this.sessionModel
      .deleteMany({ profileId: { $in: ids } }, { session })
      .exec();
  }
}
