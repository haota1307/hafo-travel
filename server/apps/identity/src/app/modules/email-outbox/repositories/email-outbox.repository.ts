import { randomUUID } from 'node:crypto';

import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  type ClientSession,
  type Connection,
  type QueryFilter,
  Types,
} from 'mongoose';

import {
  EmailOutboxDestination,
  type EmailAction,
  type EmailOutbox,
  type EmailOutboxModel,
  type EmailOutboxStatus,
} from '@common/schemas/email-outbox.schema';
import { UserModelName, type UserModel } from '@common/schemas/user.schema';
import {
  dueOutboxFilter,
  ownedOutboxFilter,
} from '@common/utils/outbox-mongo.util';
import type {
  OutboxEntry,
  OutboxLease,
} from '@common/utils/outbox-worker.util';

export type NewEmailRequest = Pick<
  EmailOutbox,
  'action' | 'email' | 'subject' | 'locale' | 'claims' | 'processId'
>;

export type ClaimedEmail = EmailOutbox & OutboxEntry;

export type FinishedStatus = Exclude<EmailOutboxStatus, 'pending'>;

const deliveryFields = {
  encryptedPayload: '',
  leaseToken: '',
  leaseExpiresAt: '',
  nextAttemptAt: '',
};

@Injectable()
export class EmailOutboxRepository implements OnModuleInit {
  constructor(
    @InjectModel(EmailOutboxDestination.name)
    private readonly emails: EmailOutboxModel,
    @InjectModel(UserModelName) private readonly users: UserModel,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async onModuleInit() {
    await this.emails.init();
  }

  transaction<T>(run: (session: ClientSession) => Promise<T>) {
    return this.connection.transaction(run);
  }

  findCurrent(
    { email, action }: Pick<NewEmailRequest, 'email' | 'action'>,
    session: ClientSession,
  ) {
    return this.emails
      .findOne({ email, action, current: true })
      .session(session)
      .lean()
      .exec();
  }

  async replaceCurrent(
    input: NewEmailRequest,
    acceptedAt: Date,
    previousRequestId: string | undefined,
    session: ClientSession,
  ) {
    if (previousRequestId) {
      await this.emails.updateOne(
        { requestId: previousRequestId, current: true },
        { $set: { current: false } },
        { session },
      );
    }

    const id = randomUUID();
    await this.emails.create(
      [
        {
          ...input,
          requestId: id,
          acceptedAt,
          current: true,
          status: 'pending',
          nextAttemptAt: acceptedAt,
        },
      ],
      { session },
    );

    return id;
  }

  async claim(now: Date, lease: OutboxLease): Promise<ClaimedEmail | null> {
    const entry = await this.emails
      .findOneAndUpdate(
        { current: true, status: 'pending', ...dueOutboxFilter(now) },
        { $set: lease },
        { sort: { nextAttemptAt: 1, requestId: 1 }, returnDocument: 'after' },
      )
      .lean()
      .exec();

    return entry ? { ...entry, ...lease, id: entry.requestId } : null;
  }

  async current(
    requestId: string,
    leaseToken: string,
  ): Promise<ClaimedEmail | null> {
    const entry = await this.emails
      .findOne({
        requestId,
        leaseToken,
        current: true,
        status: 'pending',
        leaseExpiresAt: { $gt: new Date(Date.now()) },
      })
      .lean()
      .exec();

    return entry?.leaseExpiresAt
      ? {
          ...entry,
          id: requestId,
          leaseToken,
          leaseExpiresAt: entry.leaseExpiresAt,
        }
      : null;
  }

  findUserByEmail(email: string) {
    return this.users
      .findOne({ email })
      .collation({ locale: 'en', strength: 2 })
      .select(
        '+passwordHash +googleSubject lockedAt deletedAt emailVerifiedAt email',
      )
      .lean()
      .exec();
  }

  hasGoogleSubject(googleSubject: string) {
    return this.users.exists({ googleSubject }).exec();
  }

  async findUserByDocumentId(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    return this.users
      .findById(id)
      .select('+passwordHash lockedAt deletedAt credentialVersion')
      .lean()
      .exec();
  }

  findUserByUserId(userId: string) {
    return this.users
      .findOne({ userId })
      .select(
        '+passwordHash +googleSubject +invitationVersion lockedAt deletedAt',
      )
      .lean()
      .exec();
  }

  beginSend(
    entry: ClaimedEmail,
    now: Date,
    payload?: { encryptedPayload: string; linkExpiresAt: Date },
  ) {
    return this.emails
      .updateOne(this.ownedEntry(entry, now), {
        $inc: { attempts: 1 },
        ...(payload && { $set: payload }),
      })
      .exec();
  }

  async retry(
    entry: ClaimedEmail,
    nextAttemptAt: Date,
    now: Date,
    attempt: number,
  ) {
    const result = await this.emails
      .updateOne(this.ownedEntry(entry, now), {
        $set: { nextAttemptAt },
        $max: { attempts: attempt },
        $unset: { leaseToken: '', leaseExpiresAt: '' },
      })
      .exec();

    return result.modifiedCount === 1;
  }

  async finish(
    entry: ClaimedEmail,
    status: FinishedStatus,
    purgeAt: Date,
    invitationResendAt: Date,
    session: ClientSession,
    attempt?: number,
  ) {
    const result = await this.emails
      .updateOne(
        this.ownedEntry(entry, new Date(Date.now())),
        {
          $set: { status, purgeAt },
          ...(attempt !== undefined && { $max: { attempts: attempt } }),
          $unset: deliveryFields,
        },
        { session },
      )
      .exec();

    if (
      result.modifiedCount &&
      entry.action === 'accept-invitation' &&
      entry.claims?.version
    ) {
      await this.users
        .updateOne(
          {
            userId: entry.subject,
            invitationDelivery: 'pending',
            $or: [
              { invitationVersion: entry.claims.version },
              {
                invitationVersion: null,
                invitationResendAt,
              },
            ],
          },
          {
            $set: {
              invitationDelivery: status === 'sent' ? status : 'failed',
            },
          },
          { session, timestamps: false },
        )
        .exec();
    }

    return result.modifiedCount === 1;
  }

  hasCurrentLegacyReplacement(
    action: EmailAction,
    subject: string,
    email?: string,
  ) {
    const filter = email ? { email } : { subject };

    return this.emails.exists({ ...filter, action, current: true }).exec();
  }

  validLink(action: EmailAction, subject: string, requestId: string) {
    return this.emails
      .exists(this.linkFilter(action, subject, requestId))
      .exec();
  }

  async consumeLink(
    action: EmailAction,
    subject: string,
    requestId: string,
    consumedAt: Date,
    purgeAt: Date,
    session: ClientSession,
  ) {
    const filter = this.linkFilter(action, subject, requestId);
    const cancelled = await this.emails
      .updateOne(
        { ...filter, status: 'pending' },
        {
          $set: {
            consumedAt,
            status: 'cancelled',
            purgeAt,
          },
          $unset: deliveryFields,
        },
        { session },
      )
      .exec();

    if (cancelled.modifiedCount === 1) {
      return true;
    }

    const updated = await this.emails
      .updateOne(
        filter,
        { $set: { consumedAt }, $unset: { encryptedPayload: '' } },
        { session },
      )
      .exec();

    return updated.modifiedCount === 1;
  }

  private ownedEntry(entry: ClaimedEmail, now: Date): QueryFilter<EmailOutbox> {
    return {
      requestId: entry.id,
      current: true,
      status: 'pending',
      ...ownedOutboxFilter(entry, now),
    };
  }

  private linkFilter(
    action: EmailAction,
    subject: string,
    requestId: string,
  ): QueryFilter<EmailOutbox> {
    return {
      action,
      subject,
      requestId,
      current: true,
      status: { $in: ['pending', 'sent', 'failed'] },
      linkExpiresAt: { $gt: new Date(Date.now()) },
      consumedAt: null,
    };
  }
}
