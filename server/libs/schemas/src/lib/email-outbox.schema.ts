import { Prop, Schema } from '@nestjs/mongoose';
import { SchemaTypes, type Model } from 'mongoose';

import { BaseSchema, createSchema } from './base.schema';

export type EmailAction =
  'verify-email' | 'reset-password' | 'verify-google' | 'accept-invitation';

export type EmailActionClaims = {
  version?: string;
  email?: string;
  customer?: boolean;
};

export type EmailDeliveryStatus = 'pending' | 'sent' | 'failed';

export type EmailOutboxStatus = EmailDeliveryStatus | 'cancelled' | 'expired';

@Schema({ collection: 'email_outbox', autoIndex: true })
export class EmailOutbox extends BaseSchema {
  @Prop({ type: String, required: true, unique: true })
  requestId: string;

  @Prop({ type: String, required: true })
  action: EmailAction;

  @Prop({ type: String, required: true })
  email: string;

  @Prop({ type: String, required: true })
  subject: string;

  @Prop({ type: String, required: true })
  locale: string;

  @Prop({ type: SchemaTypes.Mixed })
  claims?: EmailActionClaims;

  @Prop({ type: String })
  processId?: string;

  @Prop({ type: Boolean, required: true })
  current: boolean;

  @Prop({ type: String, required: true })
  status: EmailOutboxStatus;

  @Prop({ type: Date, required: true })
  acceptedAt: Date;

  @Prop({ type: Date })
  nextAttemptAt?: Date;

  @Prop({ type: Number, default: 0 })
  attempts: number;

  @Prop({ type: String })
  leaseToken?: string;

  @Prop({ type: Date })
  leaseExpiresAt?: Date;

  @Prop({ type: Date })
  linkExpiresAt?: Date;

  @Prop({ type: String })
  encryptedPayload?: string;

  @Prop({ type: Date })
  consumedAt?: Date;

  @Prop({ type: Date })
  purgeAt?: Date;
}

export const EmailOutboxSchema = createSchema(EmailOutbox);

EmailOutboxSchema.index(
  { email: 1, action: 1 },
  { unique: true, partialFilterExpression: { current: true } },
);
EmailOutboxSchema.index({ action: 1, subject: 1, current: 1 });
EmailOutboxSchema.index({ status: 1, nextAttemptAt: 1, requestId: 1 });
EmailOutboxSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export type EmailOutboxModel = Model<EmailOutbox>;

export const EmailOutboxDestination = {
  name: EmailOutbox.name,
  schema: EmailOutboxSchema,
};
