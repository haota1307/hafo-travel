import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { SendEmailRequest } from '@common/interfaces/grpc/notification/v1/notification';
import type {
  EmailLookup,
  PreparedEmail,
} from '@common/interfaces/grpc/notification/v1/notification';
import type { EmailResult } from '@common/interfaces/kafka/email.dto';
import { KafkaService, sendEmail } from '@common/kafka';
import { OutboxWorker } from '@common/utils/outbox-worker.util';

import { AccountEmailService } from '@identity/email-outbox/services/account-email.service';
import { EmailActionTokenService } from '@identity/email-outbox/services/email-action-token.service';
import type { AuthConfiguration } from '@identity/config/auth.configuration';
import {
  EmailOutboxRepository,
  type ClaimedEmail,
} from '@identity/email-outbox/repositories/email-outbox.repository';

import { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';

const START_LIMIT_MS = 15 * 60_000;
const LINK_TTL_MS = 30 * 60_000;
const RETRY_DELAYS_MS = [5000, 15_000, 30_000, 60_000, 180_000];
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

function deliveryDeadline(entry: ClaimedEmail) {
  return (
    entry.linkExpiresAt?.getTime() ??
    entry.acceptedAt.getTime() + START_LIMIT_MS + 1
  );
}

function terminalDelivery(entry: ClaimedEmail, now: Date) {
  if (deliveryDeadline(entry) <= now.getTime()) {
    return entry.linkExpiresAt ? 'expired' : 'failed';
  }
  if (entry.attempts >= MAX_ATTEMPTS) {
    return 'failed';
  }
}

@Injectable()
export class EmailOutboxPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(EmailOutboxPublisher.name);
  private readonly encryptionKey: Buffer;
  private readonly worker: OutboxWorker<ClaimedEmail, void>;

  constructor(
    private readonly repository: EmailOutboxRepository,
    private readonly outbox: EmailOutboxService,
    private readonly mail: AccountEmailService,
    private readonly tokens: EmailActionTokenService,
    private readonly kafka: KafkaService,
    configuration: ConfigService,
  ) {
    const { RF_TOKEN_KEY } =
      configuration.getOrThrow<AuthConfiguration>('AUTH_CONFIG');
    this.encryptionKey = createHmac('sha256', RF_TOKEN_KEY)
      .update('identity/email-payload/v1')
      .digest();
    this.worker = new OutboxWorker({
      name: 'email',
      logger: this.logger,
      claim: (now, lease) => this.repository.claim(now, lease),
      deliver: async (entry) => {
        const now = new Date(Date.now());

        if (!entry.linkExpiresAt && terminalDelivery(entry, now)) {
          await this.outbox.finish(entry, 'failed', now);

          return;
        }

        await this.kafka.sendCommand(
          sendEmail,
          { requestId: entry.id, kind: 'account', source: 'identity' },
          {
            key: entry.id,
            processId: entry.processId,
            messageId: entry.leaseToken,
          },
        );
      },
      complete: () => Promise.resolve(),
      fail: (entry, failure, now) =>
        this.repository.retry(
          entry,
          new Date(now.getTime() + 5000),
          now,
          entry.attempts,
        ),
      classifyError: () => ({ code: 'broker' }),
    });
  }

  onApplicationBootstrap() {
    this.worker.start();
  }

  onModuleDestroy() {
    return this.worker.stop();
  }

  runDue() {
    return this.worker.runDue();
  }

  async accept({ requestId, status }: EmailResult, leaseToken: string) {
    const entry = await this.repository.current(requestId, leaseToken);

    if (!entry) {
      return;
    }

    const now = new Date(Date.now());

    if (status === 'retry') {
      const terminal = terminalDelivery(entry, now);

      if (terminal) {
        await this.outbox.finish(entry, terminal, now);

        return;
      }

      const delay = RETRY_DELAYS_MS[Math.max(0, entry.attempts - 1)];
      const next = new Date(
        Math.min(
          deliveryDeadline(entry),
          now.getTime() + Math.round(delay * (0.9 + Math.random() * 0.2)),
        ),
      );
      await this.repository.retry(entry, next, now, entry.attempts);

      return;
    }

    await this.outbox.finish(
      entry,
      status === 'skipped' ? 'cancelled' : status,
      now,
    );
  }

  async prepare({
    requestId,
    leaseToken,
  }: EmailLookup): Promise<PreparedEmail> {
    const entry = await this.repository.current(requestId, leaseToken);

    if (!entry) {
      return { status: 'lost' };
    }

    const beforeLookup = terminalDelivery(entry, new Date(Date.now()));

    if (beforeLookup) {
      return { status: beforeLookup };
    }

    const eligible = await this.outbox.isEligible(entry).catch(() => undefined);

    if (eligible === undefined) {
      await this.repository.beginSend(entry, new Date(Date.now()));

      return { status: 'retry' };
    }

    const now = new Date(Date.now());
    const afterLookup = terminalDelivery(entry, now);

    if (afterLookup) {
      return { status: afterLookup };
    }
    if (!eligible) {
      return { status: 'skipped' };
    }

    let prepared: Parameters<EmailOutboxRepository['beginSend']>[2];
    let request: SendEmailRequest;

    if (entry.encryptedPayload) {
      request = this.decodePayload(entry.id, entry.encryptedPayload);
    } else {
      const linkExpiresAt = new Date(now.getTime() + LINK_TTL_MS);
      const token = await this.tokens.issue(
        entry.action,
        entry.subject,
        entry.claims,
        {
          requestId: entry.id,
          startedAt: now,
        },
      );

      request = this.mail.compose(
        entry.action,
        entry.email,
        token,
        entry.locale,
        entry.id,
      );
      prepared = {
        encryptedPayload: this.encodePayload(entry.id, request),
        linkExpiresAt,
      };
    }

    const startAt = new Date(Date.now());
    const afterPreparation = terminalDelivery(entry, startAt);

    if (afterPreparation) {
      return { status: afterPreparation };
    }

    const started = await this.repository.beginSend(entry, startAt, prepared);

    if (!started.modifiedCount) {
      return { status: 'lost' };
    }

    return { status: 'ready', request };
  }

  private encodePayload(id: string, request: SendEmailRequest) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    cipher.setAAD(Buffer.from(id));

    return Buffer.concat([
      iv,
      cipher.update(JSON.stringify(request)),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString('base64url');
  }

  private decodePayload(id: string, payload: string): SendEmailRequest {
    try {
      const bytes = Buffer.from(payload, 'base64url');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.encryptionKey,
        bytes.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from(id));
      decipher.setAuthTag(bytes.subarray(-16));

      return JSON.parse(
        Buffer.concat([
          decipher.update(bytes.subarray(12, -16)),
          decipher.final(),
        ]).toString('utf8'),
      ) as SendEmailRequest;
    } catch {
      throw new BadRequestException('Stored email payload is unreadable');
    }
  }
}
