import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import type {
  OutboxFailure,
  OutboxLease,
} from '@common/utils/outbox-worker.util';
import { getProcessId } from '@common/utils/string.util';

import type { NotificationEntry } from './delivery';

export async function setNotificationProcessId(
  manager: EntityManager,
  processId?: string,
) {
  if (processId) {
    await manager.query(
      "SELECT set_config('app.notification_process_id', $1, true)",
      [processId],
    );
  }
}

export async function nextNotificationVersion(manager: EntityManager) {
  const [{ version }] = await manager.query<{ version: string }[]>(
    "SELECT nextval('notification_work_version') AS version",
  );

  return Number(version);
}

export async function enqueueNotification(
  manager: EntityManager,
  payload: CreateInAppNotificationDto,
  processId = getProcessId(),
) {
  await manager.query(
    'INSERT INTO notification_outbox (id, payload, process_id) VALUES ($1,$2,$3)',
    [randomUUID(), payload, processId],
  );
}

@Injectable()
export class NotificationOutboxRepository {
  constructor(private readonly database: DataSource) {}

  async claim(now: Date, lease: OutboxLease) {
    const [[entry]] = await this.database.query<[NotificationEntry[], number]>(
      `UPDATE notification_outbox
       SET lease_token = $2, available_at = $3
       WHERE id = (
         SELECT id FROM notification_outbox WHERE available_at <= $1
         ORDER BY available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
       )
       RETURNING id, payload, process_id AS "processId", attempts,
                 lease_token AS "leaseToken", available_at AS "leaseExpiresAt"`,
      [now, lease.leaseToken, lease.leaseExpiresAt],
    );

    return entry ?? null;
  }

  complete(entry: NotificationEntry) {
    return this.database.query(
      'DELETE FROM notification_outbox WHERE id = $1 AND lease_token = $2',
      [entry.id, entry.leaseToken],
    );
  }

  async fail(entry: NotificationEntry, failure: OutboxFailure) {
    const [, count] = await this.database.query<[unknown[], number]>(
      `UPDATE notification_outbox
       SET lease_token = NULL, attempts = $3, available_at = $4
       WHERE id = $1 AND lease_token = $2`,
      [entry.id, entry.leaseToken, failure.attempt, failure.retryAt],
    );

    return count === 1;
  }
}
