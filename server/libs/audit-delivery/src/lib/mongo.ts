import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import {
  type AuditOutboxModel,
  AuditOutboxModelName,
} from '@common/schemas/audit-outbox.schema';
import {
  dueOutboxFilter,
  ownedOutboxFilter,
} from '@common/utils/outbox-mongo.util';
import type { AuditReceiptDto } from '@common/interfaces/kafka/audit-events.dto';
import type { KafkaMessageContext } from '@common/kafka';
import type { OutboxLease } from '@common/utils/outbox-worker.util';

import {
  auditDigest,
  auditMessageKey,
  matchesAuditReceipt,
  type ClaimedAuditEvent,
} from './delivery';

@Injectable()
export class MongoAuditDelivery {
  private readonly logger = new Logger(MongoAuditDelivery.name);

  constructor(
    @InjectModel(AuditOutboxModelName)
    private readonly outbox: AuditOutboxModel,
  ) {}

  async initialize() {
    await this.outbox.init();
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
      event: entry.event,
      attempts: entry.attempts ?? 0,
    };
  }

  async accept(
    source: 'identity' | 'media',
    receipt: AuditReceiptDto,
    context: KafkaMessageContext,
  ) {
    if (!matchesAuditReceipt(source, receipt, context)) {
      return;
    }

    const pending = await this.outbox
      .findOne({
        eventId: receipt.eventId,
        failedAt: null,
        'event.source': receipt.source,
        'event.processId': context.metadata.processId,
      })
      .lean()
      .exec();

    if (
      !pending ||
      auditMessageKey(pending.event) !== context.key ||
      auditDigest(pending.event) !== receipt.digest
    ) {
      return;
    }

    const filter = { _id: pending._id, event: pending.event, failedAt: null };

    if (receipt.result === 'stored') {
      await this.outbox.deleteOne(filter).exec();

      return;
    }

    const result = await this.outbox
      .updateOne(filter, {
        $set: { failedAt: new Date(), failureCode: receipt.result },
        $unset: { leaseToken: 1, leaseExpiresAt: 1 },
      })
      .exec();

    if (result.modifiedCount === 1) {
      this.logger.warn({
        outbox: 'audit',
        entryId: receipt.eventId,
        code: receipt.result,
        message: 'Audit rejected event',
      });
    }
  }

  async reschedule(entry: ClaimedAuditEvent, retryAt: Date, now: Date) {
    const result = await this.outbox
      .updateOne(
        { eventId: entry.id, ...ownedOutboxFilter(entry, now) },
        {
          $set: { nextAttemptAt: retryAt },
          $inc: { attempts: 1 },
          $unset: { leaseToken: 1, leaseExpiresAt: 1 },
        },
      )
      .exec();

    return result.matchedCount === 1;
  }
}
