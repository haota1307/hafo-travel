import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { KafkaService, knowledgeChanged } from '@common/kafka';
import {
  OutboxWorker,
  type OutboxEntry,
} from '@common/utils/outbox-worker.util';

type Entry = OutboxEntry & {
  slug: string;
  locale: 'vi' | 'en';
  version: string;
  removed: boolean;
  processId: string;
};

@Injectable()
export class TourKnowledgePublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker: OutboxWorker<Entry, void>;

  constructor(db: DataSource, kafka: KafkaService) {
    this.worker = new OutboxWorker({
      name: 'tour knowledge',
      logger: new Logger(TourKnowledgePublisher.name),
      claim: async (now, lease) => {
        const rows = await db.query<Entry[]>(
          `WITH candidate AS (
             SELECT version FROM tour_knowledge_outbox
             WHERE available_at <= $1 AND (lease_expires_at IS NULL OR lease_expires_at <= $1)
             ORDER BY version LIMIT 1 FOR UPDATE SKIP LOCKED
           ), claimed AS (
             UPDATE tour_knowledge_outbox o
             SET lease_token = $2, lease_expires_at = $3
             FROM candidate WHERE o.version = candidate.version
             RETURNING o.*
           )
           SELECT id, version, slug, locale, removed, process_id AS "processId",
                  attempts, lease_token AS "leaseToken", lease_expires_at AS "leaseExpiresAt"
           FROM claimed`,
          [now, lease.leaseToken, lease.leaseExpiresAt],
        );

        return rows.at(0) ?? null;
      },
      deliver: ({ slug: key, locale, version, removed, processId, id }) =>
        kafka.publish(
          knowledgeChanged,
          { key, locale, version: Number(version), removed, kind: 'tour' },
          { key: 'tour:' + key + ':' + locale, processId, messageId: id },
        ),
      complete: (entry) =>
        db.query(
          'DELETE FROM tour_knowledge_outbox WHERE version=$1 AND lease_token=$2',
          [entry.version, entry.leaseToken],
        ),
      fail: async (entry, failure) => {
        const [, count] = await db.query(
          `UPDATE tour_knowledge_outbox
           SET attempts = $3, available_at = $4, lease_token = NULL, lease_expires_at = NULL
           WHERE version = $1 AND lease_token = $2`,
          [entry.version, entry.leaseToken, failure.attempt, failure.retryAt],
        );

        return count === 1;
      },
      classifyError: () => ({ code: 'broker' }),
    });
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }
}
