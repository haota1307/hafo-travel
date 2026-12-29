import { Logger } from '@nestjs/common';

import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import type { KafkaService } from '@common/kafka';
import {
  OutboxWorker,
  type OutboxEntry,
  type OutboxFailure,
  type OutboxLease,
} from '@common/utils/outbox-worker.util';

import { createInAppNotification } from './topic';

export type NotificationEntry = OutboxEntry & {
  payload: CreateInAppNotificationDto;
  processId: string;
};

type NotificationDelivery = {
  claim(now: Date, lease: OutboxLease): Promise<NotificationEntry | null>;
  complete(entry: NotificationEntry, now: Date): Promise<unknown>;
  fail(
    entry: NotificationEntry,
    failure: OutboxFailure,
    now: Date,
  ): Promise<boolean>;
};

export function notificationDeliveryWorker(
  kafka: KafkaService,
  repository: NotificationDelivery,
) {
  return new OutboxWorker<NotificationEntry, void>({
    name: 'notification',
    logger: new Logger('NotificationOutboxPublisher'),
    claim: (now, lease) => repository.claim(now, lease),
    deliver: ({ id, payload, processId }) =>
      kafka.sendCommand(createInAppNotification, payload, {
        messageId: id,
        key: payload.target.id,
        processId,
      }),
    complete: (entry, _, now) => repository.complete(entry, now),
    fail: (entry, failure, now) => repository.fail(entry, failure, now),
    classifyError: (error) => ({
      code: error instanceof Error ? error.name : 'publish_failed',
    }),
    warnAtAttempt: 10,
  });
}
