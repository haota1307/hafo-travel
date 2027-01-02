import { Prop, Schema } from '@nestjs/mongoose';
import { SchemaTypes, type Model } from 'mongoose';

import type { KnowledgeChange } from '@common/interfaces/kafka/knowledge.dto';

import { BaseSchema, createSchema } from './base.schema';

@Schema({ collection: 'knowledge_outbox', autoIndex: true, minimize: false })
export class KnowledgeOutbox extends BaseSchema {
  @Prop({ type: String, required: true, unique: true })
  messageId: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  payload: KnowledgeChange;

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

export const KnowledgeOutboxModelName = KnowledgeOutbox.name;

export const KnowledgeOutboxSchema = createSchema(KnowledgeOutbox);
KnowledgeOutboxSchema.index({ nextAttemptAt: 1, messageId: 1 });

export type KnowledgeOutboxModel = Model<KnowledgeOutbox>;

export const KnowledgeOutboxDestination = {
  name: KnowledgeOutboxModelName,
  schema: KnowledgeOutboxSchema,
};
