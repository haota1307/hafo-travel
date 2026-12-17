import { BadRequestException, Injectable } from '@nestjs/common';
import type { ClientSession } from 'mongoose';

import type { EmailAction } from '@common/schemas/email-outbox.schema';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';

import {
  AuditOutboxService,
  auditMutation,
} from '@identity/audit-outbox/services/audit-outbox.service';
import {
  EmailOutboxRepository,
  type ClaimedEmail,
  type FinishedStatus,
  type NewEmailRequest,
} from '@identity/email-outbox/repositories/email-outbox.repository';

const RESEND_COOLDOWN_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

function resendDeadline(acceptedAt: Date) {
  return new Date(acceptedAt.getTime() + RESEND_COOLDOWN_MS);
}

function retentionDeadline(status: FinishedStatus, now: Date) {
  return new Date(now.getTime() + (status === 'failed' ? 30 : 7) * DAY_MS);
}

@Injectable()
export class EmailOutboxService {
  constructor(
    private readonly repository: EmailOutboxRepository,
    private readonly audit: AuditOutboxService,
  ) {}

  async enqueue(input: NewEmailRequest, session?: ClientSession) {
    const request = { ...input, email: input.email.trim().toLowerCase() };

    if (session) {
      return this.enqueueWithinTransaction(request, session);
    }

    const enqueue = () =>
      this.repository.transaction((session) =>
        this.enqueueWithinTransaction(request, session),
      );

    try {
      return await enqueue();
    } catch (error) {
      if (!isMongoDuplicateKeyError(error)) {
        throw error;
      }

      return enqueue();
    }
  }

  private async enqueueWithinTransaction(
    input: NewEmailRequest,
    session: ClientSession,
  ) {
    const acceptedAt = new Date(Date.now());
    const previous = await this.repository.findCurrent(input, session);

    if (
      previous &&
      (previous.status === 'pending' ||
        acceptedAt < resendDeadline(previous.acceptedAt))
    ) {
      return null;
    }

    const id = await this.repository.replaceCurrent(
      input,
      acceptedAt,
      previous?.requestId,
      session,
    );

    if (input.action === 'verify-email') {
      await this.audit.record(
        session,
        { type: 'guest' },
        input.processId,
        auditMutation('registration.request', { type: 'registration', id }),
      );
    }

    return { id, acceptedAt, resendAt: resendDeadline(acceptedAt) };
  }

  async isEligible({ action, subject, claims, email }: ClaimedEmail) {
    switch (action) {
      case 'verify-email':
        return !(await this.repository.findUserByEmail(email));
      case 'reset-password': {
        const user = await this.repository.findUserByDocumentId(subject);

        return (
          !!user &&
          !user.lockedAt &&
          !user.deletedAt &&
          typeof user.passwordHash === 'string' &&
          (claims?.version
            ? user.credentialVersion === claims.version
            : !Object.hasOwn(user, 'credentialVersion'))
        );
      }
      case 'accept-invitation': {
        if (!claims?.version) {
          return false;
        }

        const user = await this.repository.findUserByUserId(subject);

        return (
          !!user &&
          user.invitationVersion === claims.version &&
          !user.lockedAt &&
          !user.deletedAt &&
          (user.passwordHash == null || user.passwordHash === '') &&
          (user.googleSubject == null || user.googleSubject === '')
        );
      }
      case 'verify-google': {
        if (await this.repository.hasGoogleSubject(subject)) {
          return false;
        }

        const user = await this.repository.findUserByEmail(email);

        return (
          !user ||
          (!user.lockedAt &&
            !user.deletedAt &&
            !user.googleSubject &&
            !!user.passwordHash &&
            !!user.emailVerifiedAt &&
            user.email === email)
        );
      }
    }
  }

  finish(
    entry: ClaimedEmail,
    status: FinishedStatus,
    now: Date,
    attempt?: number,
  ) {
    return this.repository.transaction(async (session) => {
      const recorded = await this.repository.finish(
        entry,
        status,
        retentionDeadline(status, now),
        resendDeadline(entry.acceptedAt),
        session,
        attempt,
      );

      if (
        recorded &&
        entry.action !== 'reset-password' &&
        (status === 'sent' || status === 'failed')
      ) {
        await this.audit.record(
          session,
          { type: 'system' },
          entry.processId,
          auditMutation(
            status === 'sent' ? 'email.sent' : 'email.failed',
            { type: 'emailRequest', id: entry.id },
            [{ name: 'purpose', after: entry.action }],
          ),
        );
      }

      return recorded;
    });
  }

  redeem<T>(
    action: EmailAction,
    subject: string,
    requestId: string,
    run: (session: ClientSession) => Promise<T>,
  ) {
    return this.repository.transaction(async (session) => {
      const consumedAt = new Date(Date.now());

      if (
        !(await this.repository.consumeLink(
          action,
          subject,
          requestId,
          consumedAt,
          retentionDeadline('cancelled', consumedAt),
          session,
        ))
      ) {
        throw new BadRequestException('Invalid or expired link');
      }

      return run(session);
    });
  }
}
