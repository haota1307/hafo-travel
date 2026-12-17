import { Prop, Schema } from '@nestjs/mongoose';
import { SchemaTypes, type Model } from 'mongoose';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';

import { BaseSchema, createSchema } from './base.schema';

@Schema({ collection: 'audit_outbox', autoIndex: true })
export class AuditOutbox extends BaseSchema {
  @Prop({ type: String, required: true, unique: true })
  eventId: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  event: AuditEvent;

  @Prop({ type: Date, required: true })
  nextAttemptAt: Date;

  @Prop({ type: Number, default: 0 })
  attempts: number;

  @Prop({ type: Date })
  failedAt?: Date;

  @Prop({ type: String })
  failureCode?: string;

  @Prop({ type: String })
  leaseToken?: string;

  @Prop({ type: Date })
  leaseExpiresAt?: Date;
}

export const AuditOutboxModelName = AuditOutbox.name;

export const AuditOutboxSchema = createSchema(AuditOutbox);
AuditOutboxSchema.index({ failedAt: 1, nextAttemptAt: 1, eventId: 1 });

export type AuditOutboxModel = Model<AuditOutbox>;

export const AuditOutboxDestination = {
  name: AuditOutboxModelName,
  schema: AuditOutboxSchema,
};
