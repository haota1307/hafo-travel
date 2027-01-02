import { randomUUID } from 'node:crypto';

import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import type { KnowledgeChange } from '@common/interfaces/kafka/knowledge.dto';
import type { OutboxEntry } from '@common/utils/outbox-worker.util';
import {
  type KnowledgeOutboxModel,
  KnowledgeOutboxModelName,
} from '@common/schemas/knowledge-outbox.schema';
import {
  dueOutboxFilter,
  ownedOutboxFilter,
} from '@common/utils/outbox-mongo.util';
import type {
  OutboxFailure,
  OutboxLease,
} from '@common/utils/outbox-worker.util';
import { getProcessId } from '@common/utils/string.util';

type PageEntry = OutboxEntry & { payload: KnowledgeChange; processId: string };

@Injectable()
export class PageKnowledgeRepository implements OnModuleInit {
  constructor(
    @InjectModel(KnowledgeOutboxModelName)
    private readonly outbox: KnowledgeOutboxModel,
  ) {}

  async onModuleInit() {
    await this.outbox.init();
  }

  async enqueue(
    session: ClientSession,
    payload: KnowledgeChange,
    processId?: string,
  ) {
    await new this.outbox({
      messageId: randomUUID(),
      payload,
      processId: processId || getProcessId(),
      nextAttemptAt: new Date(),
    }).save({ session });
  }

  async claim(now: Date, lease: OutboxLease): Promise<PageEntry | null> {
    const entry = await this.outbox
      .findOneAndUpdate(
        dueOutboxFilter(now),
        { $set: lease },
        { returnDocument: 'after', sort: { nextAttemptAt: 1, messageId: 1 } },
      )
      .lean()
      .exec();

    if (!entry) {
      return null;
    }

    return {
      ...lease,
      id: entry.messageId,
      attempts: entry.attempts,
      processId: entry.processId,
      payload: entry.payload,
    };
  }

  complete(entry: PageEntry, now: Date) {
    return this.outbox
      .deleteOne({ messageId: entry.id, ...ownedOutboxFilter(entry, now) })
      .exec();
  }

  async fail(entry: PageEntry, failure: OutboxFailure, now: Date) {
    const result = await this.outbox
      .updateOne(
        { messageId: entry.id, ...ownedOutboxFilter(entry, now) },
        {
          $set: { nextAttemptAt: failure.retryAt, attempts: failure.attempt },
          $unset: { leaseToken: 1, leaseExpiresAt: 1 },
        },
      )
      .exec();

    return result.matchedCount === 1;
  }
}
