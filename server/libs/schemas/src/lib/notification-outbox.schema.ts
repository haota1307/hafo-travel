import { Prop, Schema } from '@nestjs/mongoose';
import { SchemaTypes, type Model } from 'mongoose';

import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';

import { BaseSchema, createSchema } from './base.schema';

@Schema({ collection: 'notification_outbox', autoIndex: true, minimize: false })
export class NotificationOutbox extends BaseSchema {
  @Prop({ type: String, required: true, unique: true })
  messageId: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  payload: CreateInAppNotificationDto;

  @Prop({ type: String, required: true })
  processId: string;

  @Prop({ type: Date, required: true })
  nextAttemptAt: Date;

  @Prop({ type: Number, default: 0 })
  attempts: number;

  @Prop({ type: String })
  leaseToken?: string;

  @Prop({ type: Date })
  leaseExpiresAt?: Date;
}

export const NotificationOutboxModelName = NotificationOutbox.name;

export const NotificationOutboxSchema = createSchema(NotificationOutbox);
NotificationOutboxSchema.index({ nextAttemptAt: 1, messageId: 1 });

export type NotificationOutboxModel = Model<NotificationOutbox>;

export const NotificationOutboxDestination = {
  name: NotificationOutboxModelName,
  schema: NotificationOutboxSchema,
};
