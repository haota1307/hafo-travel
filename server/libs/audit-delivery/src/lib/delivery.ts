import { createHash } from 'node:crypto';

import { Logger } from '@nestjs/common';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import type { AuditReceiptDto } from '@common/interfaces/kafka/audit-events.dto';
import type { KafkaMessageContext, KafkaService } from '@common/kafka';
import {
  OutboxWorker,
  type OutboxEntry,
  type OutboxLease,
  retryDelay,
} from '@common/utils/outbox-worker.util';

import { auditSubmitted } from './topics';

export type ClaimedAuditEvent = OutboxEntry & { event: AuditEvent };

export interface AuditDeliveryRepository {
  claim(now: Date, lease: OutboxLease): Promise<ClaimedAuditEvent | null>;

  reschedule(
    entry: ClaimedAuditEvent,
    retryAt: Date,
    now: Date,
  ): Promise<boolean>;
}

export function auditMessageKey(event: AuditEvent) {
  return event.target?.id ?? event.eventId;
}

export function auditDeliveryWorker(
  kafka: KafkaService,
  repository: AuditDeliveryRepository,
) {
  const logger = new Logger('AuditDelivery');

  return new OutboxWorker<ClaimedAuditEvent, void>({
    name: 'audit',
    logger,
    claim: async (now, lease) => {
      const entry = await repository.claim(now, lease);

      if (entry?.attempts === 10) {
        logger.warn({
          outbox: 'audit',
          entryId: entry.id,
          attempt: entry.attempts,
          message: 'Audit acknowledgement overdue',
        });
      }

      return entry;
    },
    deliver: ({ event }) =>
      kafka.publish(
        auditSubmitted,
        { event },
        {
          key: auditMessageKey(event),
          messageId: event.eventId,
          processId: event.processId,
        },
      ),
    complete: (entry, _, now) =>
      repository.reschedule(
        entry,
        new Date(now.getTime() + retryDelay(entry.attempts + 1)),
        now,
      ),
    fail: (entry, { retryAt }, now) =>
      repository.reschedule(entry, retryAt ?? now, now),
    classifyError: () => ({ code: 'publish_failed' }),
  });
}

export function auditDigest(event: AuditEvent) {
  const canonical = JSON.stringify(event, (_, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return value;
    }

    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });

  return createHash('sha256').update(canonical).digest('hex');
}

export function matchesAuditReceipt(
  source: string,
  receipt: AuditReceiptDto,
  { metadata }: KafkaMessageContext,
) {
  return (
    metadata.source === 'audit' &&
    receipt.source === source &&
    metadata.causationId === receipt.eventId
  );
}
