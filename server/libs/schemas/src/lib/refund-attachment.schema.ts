import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

@Schema({ collection: 'refund_attachments' })
export class RefundAttachmentAsset {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: String, required: true })
  bookingId: string;

  @Prop({ type: String })
  refundId?: string;

  @Prop({ type: String, required: true })
  uploadedBy: string;

  @Prop({ type: Date, required: true })
  uploadedAt: Date;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  mimeType: string;

  @Prop({ type: Number, required: true })
  bytes: number;

  @Prop({ type: Buffer, required: true, select: false })
  content: Buffer;
}

export type RefundAttachmentAssetModel = Model<RefundAttachmentAsset>;

export const RefundAttachmentAssetDestination = {
  name: RefundAttachmentAsset.name,
  schema: SchemaFactory.createForClass(RefundAttachmentAsset),
};
