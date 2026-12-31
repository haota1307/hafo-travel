import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { KafkaTopic } from '@common/kafka';
import type {
  OutboxEntry,
  OutboxFailure,
  OutboxLease,
} from '@common/utils/outbox-worker.util';
import { getProcessId } from '@common/utils/string.util';

export type PaymentEventEntry = OutboxEntry & {
  topic: KafkaTopic<object, 'event'>;
  key: string;
  processId: string;
  payload: object;
};

export async function enqueuePaymentEvent<Payload extends object>(
  transaction: EntityManager,
  topic: KafkaTopic<Payload, 'event'>,
  key: string,
  payload: NoInfer<Payload>,
  processId = getProcessId(),
) {
  return enqueuePaymentEvents(
    transaction,
    topic,
    [{ key, payload }],
    processId,
  );
}

export async function enqueuePaymentEvents<Payload extends object>(
  transaction: EntityManager,
  topic: KafkaTopic<Payload, 'event'>,
  entries: { key: string; payload: NoInfer<Payload> }[],
  processId: string,
) {
  const events = entries.map((entry) => ({ id: randomUUID(), ...entry }));

  await transaction.query(
    `INSERT INTO payment_outbox (id, topic, key, payload, process_id)
     SELECT id, $2, key, payload, $3
     FROM jsonb_to_recordset($1) AS events(id uuid, key text, payload jsonb)`,
    [JSON.stringify(events), topic, processId],
  );
}

@Injectable()
export class PaymentOutboxRepository {
  constructor(private readonly database: DataSource) {}

  async claim(now: Date, lease: OutboxLease) {
    const [entries] = await this.database.query<[PaymentEventEntry[], number]>(
      `UPDATE payment_outbox
       SET lease_token = $2, available_at = $3
       WHERE id = (
         SELECT id FROM payment_outbox WHERE available_at <= $1
         ORDER BY available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
       )
       RETURNING id, topic, key, payload, process_id AS "processId", attempts,
                 lease_token AS "leaseToken", available_at AS "leaseExpiresAt"`,
      [now, lease.leaseToken, lease.leaseExpiresAt],
    );

    return entries.at(0) ?? null;
  }

  complete(entry: PaymentEventEntry) {
    return this.database.query(
      'DELETE FROM payment_outbox WHERE id = $1 AND lease_token = $2',
      [entry.id, entry.leaseToken],
    );
  }

  async fail(entry: PaymentEventEntry, failure: OutboxFailure) {
    const [, count] = await this.database.query<[unknown[], number]>(
      `UPDATE payment_outbox
       SET lease_token = NULL, attempts = $3, available_at = $4
       WHERE id = $1 AND lease_token = $2`,
      [entry.id, entry.leaseToken, failure.attempt, failure.retryAt],
    );

    return count === 1;
  }
}
