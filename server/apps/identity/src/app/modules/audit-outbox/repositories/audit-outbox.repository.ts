import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import {
  type AuditOutbox,
  type AuditOutboxModel,
  AuditOutboxModelName,
} from '@common/schemas/audit-outbox.schema';
import { type UserModel, UserModelName } from '@common/schemas/user.schema';
import {
  dueOutboxFilter,
  ownedOutboxFilter,
} from '@common/utils/outbox-mongo.util';
import type {
  OutboxEntry,
  OutboxFailure,
  OutboxLease,
} from '@common/utils/outbox-worker.util';

export type ClaimedAuditEvent = OutboxEntry &
  Pick<AuditOutbox, 'event' | 'eventId'>;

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

  async claim(
    now: Date,
    lease: OutboxLease,
  ): Promise<ClaimedAuditEvent | null> {
    const entry = await this.outbox
      .findOneAndUpdate(
        { failedAt: null, ...dueOutboxFilter(now) },
        { $set: lease },
        { returnDocument: 'after', sort: { nextAttemptAt: 1, eventId: 1 } },
      )
      .lean()
      .exec();

    if (!entry) {
      return null;
    }

    return {
      ...lease,
      id: entry.eventId,
      eventId: entry.eventId,
      event: entry.event,
      attempts: entry.attempts ?? 0,
    };
  }

  acknowledge(entry: ClaimedAuditEvent, now: Date) {
    return this.outbox
      .deleteOne({ eventId: entry.eventId, ...ownedOutboxFilter(entry, now) })
      .exec();
  }

  async recordFailure(
    entry: ClaimedAuditEvent,
    { retryAt }: OutboxFailure,
    now: Date,
  ) {
    const result = await this.outbox
      .updateOne(
        { eventId: entry.eventId, ...ownedOutboxFilter(entry, now) },
        {
          $set: retryAt ? { nextAttemptAt: retryAt } : { failedAt: now },
          $inc: { attempts: 1 },
          $unset: { leaseToken: 1, leaseExpiresAt: 1 },
        },
      )
      .exec();

    return result.matchedCount === 1;
  }
}
