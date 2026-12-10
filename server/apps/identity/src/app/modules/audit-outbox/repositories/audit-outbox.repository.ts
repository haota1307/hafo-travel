import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import {
  type AuditOutboxModel,
  AuditOutboxModelName,
} from '@common/schemas/audit-outbox.schema';
import { type UserModel, UserModelName } from '@common/schemas/user.schema';

@Injectable()
export class AuditOutboxRepository {
  constructor(
    @InjectModel(AuditOutboxModelName)
    private readonly outbox: AuditOutboxModel,
    @InjectModel(UserModelName) private readonly users: UserModel,
  ) {}

  async initialize() {
    await this.outbox.init();
  }

  getActor(userId: string, session: ClientSession) {
    return this.users
      .findOne({ userId })
      .select('fullName firstName lastName')
      .session(session)
      .lean()
      .exec();
  }

  async enqueueMany(events: AuditEvent[], session: ClientSession) {
    const nextAttemptAt = new Date();
    await this.outbox.insertMany(
      events.map((event) => ({ eventId: event.eventId, event, nextAttemptAt })),
      { session },
    );
  }

  getDue(now: Date, limit: number) {
    return this.outbox
      .find({ failedAt: null, nextAttemptAt: { $lte: now } })
      .sort({ nextAttemptAt: 1, eventId: 1 })
      .limit(limit)
      .lean()
      .exec();
  }

  acknowledge(eventId: string) {
    return this.outbox.deleteOne({ eventId }).exec();
  }

  retry(eventId: string, nextAttemptAt: Date) {
    return this.outbox
      .updateOne(
        { eventId },
        { $set: { nextAttemptAt }, $inc: { attempts: 1 } },
      )
      .exec();
  }

  markFailed(eventId: string) {
    return this.outbox
      .updateOne({ eventId }, { $set: { failedAt: new Date() } })
      .exec();
  }
}
