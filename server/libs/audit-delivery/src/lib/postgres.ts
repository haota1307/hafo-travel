import { Logger } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';

import type { AuditReceiptDto } from '@common/interfaces/kafka/audit-events.dto';
import type { KafkaMessageContext } from '@common/kafka';
import type { OutboxLease } from '@common/utils/outbox-worker.util';

import {
  auditDigest,
  auditMessageKey,
  matchesAuditReceipt,
  type AuditDeliveryRepository,
  type ClaimedAuditEvent,
} from './delivery';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';

export async function enqueueAuditEvent(
  manager: EntityManager,
  event: AuditEvent | AuditEvent[],
) {
  if (!manager.queryRunner?.isTransactionActive) {
    throw new Error('Audit enqueue requires a business transaction');
  }

  const events = Array.isArray(event) ? event : [event];

  await manager.query(
    `INSERT INTO audit_outbox (event_id,event)
     SELECT (item->>'eventId')::uuid, item FROM jsonb_array_elements($1) AS item`,
    [JSON.stringify(events)],
  );
}

export class PostgresAuditDelivery implements AuditDeliveryRepository {
  private readonly logger = new Logger(PostgresAuditDelivery.name);

  constructor(
    private readonly source: 'booking' | 'payment',
    private readonly db: DataSource,
  ) {}

  async claim(now: Date, lease: OutboxLease) {
    const [entry] = await this.db.query<ClaimedAuditEvent[]>(
      `
      WITH candidate AS (
        SELECT event_id FROM audit_outbox
        WHERE failed_at IS NULL AND retry_at <= $1
          AND (lease_expires_at IS NULL OR lease_expires_at <= $1)
        ORDER BY retry_at, event_id LIMIT 1 FOR UPDATE SKIP LOCKED
      ), claimed AS (
        UPDATE audit_outbox SET lease_token=$2,lease_expires_at=$3
        WHERE event_id IN (SELECT event_id FROM candidate)
        RETURNING event_id AS id,event,attempts,lease_token AS "leaseToken",lease_expires_at AS "leaseExpiresAt"
      ) SELECT * FROM claimed
    `,
      [now, lease.leaseToken, lease.leaseExpiresAt],
    );

    return entry ?? null;
  }

  async reschedule(entry: ClaimedAuditEvent, retryAt: Date, now: Date) {
    const [, affected] = await this.db.query<[unknown, number]>(
      `
      UPDATE audit_outbox SET attempts=attempts+1,retry_at=$1,lease_token=NULL,lease_expires_at=NULL
      WHERE event_id=$2 AND lease_token=$3 AND lease_expires_at>$4 AND failed_at IS NULL
    `,
      [retryAt, entry.id, entry.leaseToken, now],
    );

    return affected === 1;
  }

  async accept(receipt: AuditReceiptDto, context: KafkaMessageContext) {
    if (!matchesAuditReceipt(this.source, receipt, context)) {
      return;
    }

    const rejected = await this.db.transaction(async (manager) => {
      const [pending] = await manager.query<{ event: AuditEvent }[]>(
        'SELECT event FROM audit_outbox WHERE event_id=$1 AND failed_at IS NULL FOR UPDATE',
        [receipt.eventId],
      );

      if (
        !pending ||
        pending.event.source !== this.source ||
        pending.event.processId !== context.metadata.processId ||
        auditMessageKey(pending.event) !== context.key ||
        auditDigest(pending.event) !== receipt.digest
      ) {
        return false;
      }

      if (receipt.result === 'stored') {
        await manager.query('DELETE FROM audit_outbox WHERE event_id=$1', [
          receipt.eventId,
        ]);

        return false;
      }

      await manager.query(
        `
        UPDATE audit_outbox SET failed_at=statement_timestamp(),failure_code=$2,lease_token=NULL,lease_expires_at=NULL
        WHERE event_id=$1
      `,
        [receipt.eventId, receipt.result],
      );

      return true;
    });

    if (rejected) {
      this.logger.warn({
        outbox: 'audit',
        entryId: receipt.eventId,
        code: receipt.result,
        message: 'Audit rejected event',
      });
    }
  }
}
