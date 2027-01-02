import { createHash } from 'node:crypto';
import type { SendEmailRequest } from '@common/interfaces/grpc/notification/v1/notification';
import { Controller, Inject } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  EMAIL_SOURCE_SERVICE_NAME,
  type EmailSourceServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  EmailCommand,
  EmailResult,
} from '@common/interfaces/kafka/email.dto';
import {
  KafkaCommand,
  KafkaService,
  type KafkaMessageContext,
  sendEmail,
  emailDeliveryResult,
} from '@common/kafka';
import { normalizeError } from '@common/utils/error.util';
import { requestGrpcData } from '@common/utils/rpc.util';
import { NotificationService } from '@notification/services/notification.service';
import { InboxDatabase } from '@notification/repositories/inbox-database';

type Delivery = {
  status: EmailResult['status'] | null;
  leaseToken: string;
  expired: boolean;
  busy: boolean;
  fingerprint: string | null;
};

@Controller()
export class EmailConsumer {
  constructor(
    private readonly database: InboxDatabase,
    private readonly mail: NotificationService,
    private readonly kafka: KafkaService,
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly booking: ClientGrpc,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identity: ClientGrpc,
  ) {}

  @KafkaCommand(sendEmail)
  async receive(command: EmailCommand, { metadata }: KafkaMessageContext) {
    const { source, requestId, kind } = command;
    const { processId, messageId: leaseToken } = metadata;

    if (
      source !== metadata.source ||
      (kind === 'account') !== (source === 'identity')
    ) {
      return;
    }

    const db = await this.database.connect();
    const key = [kind, requestId];
    const outcome = await db.transaction<
      EmailResult['status'] | SendEmailRequest | undefined
    >(async (manager) => {
      await manager.query(
        'INSERT INTO email_delivery(kind,request_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
        key,
      );
      const [delivery] = await manager.query<Delivery[]>(
        `SELECT status, fingerprint, lease_token AS "leaseToken",
                status IS NULL AND lease_token IS NOT NULL
                  AND updated_at > now() - interval '25 seconds' AS busy,
                started_at <= now() - interval '23 hours' AS expired
         FROM email_delivery
         WHERE kind = $1 AND request_id = $2 FOR UPDATE`,
        key,
      );

      if (delivery.busy) {
        return;
      }
      if (
        delivery.status &&
        ((delivery.status !== 'retry' &&
          !(delivery.status === 'failed' && kind === 'departure')) ||
          delivery.leaseToken === leaseToken)
      ) {
        return delivery.status;
      }

      let result: EmailResult['status'] = 'retry';
      const service = (
        source === 'booking' ? this.booking : this.identity
      ).getService<EmailSourceServiceClient>(EMAIL_SOURCE_SERVICE_NAME);
      const prepared = await requestGrpcData(
        service.prepareEmail,
        { requestId, kind, leaseToken },
        { processId, retryOwned: true },
      ).catch(() => undefined);

      if (prepared?.status === 'lost') {
        return;
      }
      if (
        prepared?.status === 'ready' &&
        prepared.request &&
        !delivery.expired
      ) {
        const { to, subject, text, html, idempotencyKey } = prepared.request;
        const fingerprint = createHash('sha256')
          .update(JSON.stringify([to, subject, text, html, idempotencyKey]))
          .digest('hex');

        if (!delivery.fingerprint || delivery.fingerprint === fingerprint) {
          await manager.query(
            `UPDATE email_delivery
             SET status = NULL, lease_token = $3, updated_at = now(), attempts = attempts + 1,
                 started_at = coalesce(started_at, now()), fingerprint = $4
             WHERE kind = $1 AND request_id = $2`,
            [...key, leaseToken, fingerprint],
          );

          return prepared.request;
        }

        result = 'failed';
      } else if (
        prepared?.status === 'skipped' ||
        prepared?.status === 'expired'
      ) {
        result = prepared.status;
      } else if (prepared?.status === 'failed' || delivery.expired) {
        result = 'failed';
      }

      await manager.query(
        `UPDATE email_delivery SET status = $3, lease_token = $4, updated_at = now()
         WHERE kind = $1 AND request_id = $2`,
        [...key, result, leaseToken],
      );

      return result;
    });

    if (!outcome) {
      return;
    }

    let status: EmailResult['status'];

    if (typeof outcome === 'string') {
      status = outcome;
    } else {
      try {
        await this.mail.sendEmail(outcome, { processId });
        status = 'sent';
      } catch (error) {
        const { statusCode } = normalizeError(error);
        status =
          statusCode < 500 && ![408, 425, 429, 499].includes(statusCode)
            ? 'failed'
            : 'retry';
      }

      const [, count] = await db.query(
        `UPDATE email_delivery SET status = $3, updated_at = now()
         WHERE kind = $1 AND request_id = $2 AND lease_token = $4`,
        [...key, status, leaseToken],
      );

      if (!count) {
        return;
      }
    }

    await this.kafka.publish(
      emailDeliveryResult,
      { source, requestId, kind, status },
      { key: requestId, processId, causationId: leaseToken },
    );
  }
}
