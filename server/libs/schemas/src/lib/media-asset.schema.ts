import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import { BaseSchema, createSchema } from './base.schema';

@Schema({ _id: false })
export class MediaImageMetadata {
  @Prop({ type: String, required: true })
  assetId: string;

  @Prop({ type: String, required: true })
  url: string;

  @Prop({ type: String, required: true })
  format: string;

  @Prop({ type: Number, required: true })
  bytes: number;

  @Prop({ type: Number, required: true })
  width: number;

  @Prop({ type: Number, required: true })
  height: number;
}

@Schema({ collection: 'media_assets', autoIndex: true })
export class MediaAsset extends BaseSchema {
  @Prop({ type: String, required: true, unique: true })
  mediaId: string;

  @Prop({ type: String, required: true })
  ownerUserId: string;

  @Prop({ type: String, required: true })
  publicId: string;

  @Prop({ type: String, required: true })
  expectedFormat: string;

  @Prop({ type: String, required: true, enum: ['pending', 'ready'] })
  status: 'pending' | 'ready';

  @Prop({ type: SchemaFactory.createForClass(MediaImageMetadata) })
  image?: MediaImageMetadata;
}

export const MediaAssetModelName = MediaAsset.name;
export const MediaAssetSchema = createSchema(MediaAsset);

export type MediaAssetModel = Model<MediaAsset>;

export const MediaAssetDestination = {
  name: MediaAssetModelName,
  schema: MediaAssetSchema,
};
