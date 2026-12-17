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
import { normalizeError } from '@common/utils/error.util';
import {
  OutboxWorker,
  type OutboxFailure,
} from '@common/utils/outbox-worker.util';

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
type DeliveryResult = 'sent' | 'cancelled' | 'expired' | 'failed' | 'lost';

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
  private readonly worker: OutboxWorker<ClaimedEmail, DeliveryResult>;

  constructor(
    private readonly repository: EmailOutboxRepository,
    private readonly outbox: EmailOutboxService,
    private readonly mail: AccountEmailService,
    private readonly tokens: EmailActionTokenService,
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
      deliver: (entry) => this.deliver(entry),
      complete: (entry, result, now) => this.complete(entry, result, now),
      fail: (entry, failure, now) => this.fail(entry, failure, now),
      classifyError: (error) => {
        const { statusCode: code } = normalizeError(error);

        return {
          code,
          permanent: code < 500 && ![408, 425, 429, 499].includes(code),
        };
      },
      maxAttempts: MAX_ATTEMPTS,
      delayMs: (attempt) =>
        Math.round(RETRY_DELAYS_MS[attempt - 1] * (0.9 + Math.random() * 0.2)),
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

  private async deliver(entry: ClaimedEmail): Promise<DeliveryResult> {
    const beforeLookup = terminalDelivery(entry, new Date(Date.now()));

    if (beforeLookup) {
      return beforeLookup;
    }

    const eligible = await this.outbox.isEligible(entry);
    const now = new Date(Date.now());
    const afterLookup = terminalDelivery(entry, now);

    if (afterLookup) {
      return afterLookup;
    }
    if (!eligible) {
      return 'cancelled';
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
      return afterPreparation;
    }

    const started = await this.repository.beginSend(entry, startAt, prepared);

    if (!started.modifiedCount) {
      return 'lost';
    }

    entry.linkExpiresAt ??= prepared?.linkExpiresAt;
    await this.mail.deliver(request, { processId: entry.processId });

    return 'sent';
  }

  private async complete(
    entry: ClaimedEmail,
    result: DeliveryResult,
    now: Date,
  ) {
    if (result === 'lost') {
      return;
    }

    const recorded = await this.outbox.finish(entry, result, now);

    if (recorded && result === 'failed') {
      this.logger.warn({
        outbox: 'email',
        entryId: entry.id,
        attempts: entry.attempts,
        reason: entry.attempts >= MAX_ATTEMPTS ? 'exhausted' : 'start_timeout',
        message: 'Email delivery ended before provider acknowledgement',
      });
    }
  }

  private fail(entry: ClaimedEmail, failure: OutboxFailure, now: Date) {
    const deadline = deliveryDeadline(entry);

    if (failure.retryAt && now.getTime() < deadline) {
      const nextAttemptAt = new Date(
        Math.min(deadline, failure.retryAt.getTime()),
      );

      return this.repository.retry(entry, nextAttemptAt, now, failure.attempt);
    }

    return this.outbox.finish(
      entry,
      failure.retryAt && entry.linkExpiresAt ? 'expired' : 'failed',
      now,
      failure.attempt,
    );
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
