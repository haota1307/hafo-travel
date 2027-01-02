import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import { mediaImageSchema, type StoredMediaImage } from './media-image.schema';
import { createSchema } from './base.schema';

@Schema({ _id: false })
class SiteSettingsValues {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, default: '' })
  taglineVi: string;

  @Prop({ type: String, default: '' })
  taglineEn: string;

  @Prop({ type: String, default: '' })
  phone: string;

  @Prop({ type: String, default: '' })
  email: string;

  @Prop({ type: String, default: '' })
  address: string;

  @Prop({ type: String, default: '' })
  mapUrl: string;

  @Prop({ type: String, default: '' })
  zaloUrl: string;

  @Prop({ type: String, default: '' })
  facebookUrl: string;

  @Prop({ type: String, default: '' })
  titleVi: string;

  @Prop({ type: String, default: '' })
  titleEn: string;

  @Prop({ type: String, default: '' })
  descriptionVi: string;

  @Prop({ type: String, default: '' })
  descriptionEn: string;
}

@Schema({ collection: 'site_settings' })
export class SiteSettingsDocument {
  @Prop({
    type: {
      _id: false,
      guestDailyLimit: { type: Number, required: true },
      guestPerMinute: { type: Number, required: true },
      guestIpDailyLimit: { type: Number, required: true },
      userDailyLimit: { type: Number, required: true },
      userPerMinute: { type: Number, required: true },
    },
    default: undefined,
  })
  assistant?: import('@common/interfaces/grpc/identity/v1/identity').AssistantLimits;

  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Number, required: true })
  version: number;

  @Prop({
    type: SchemaFactory.createForClass(SiteSettingsValues),
    required: true,
  })
  values: SiteSettingsValues;

  @Prop({ type: mediaImageSchema, default: null })
  logo: StoredMediaImage | null;

  @Prop({ type: mediaImageSchema, default: null })
  favicon: StoredMediaImage | null;

  @Prop({ type: mediaImageSchema, default: null })
  sharingImage: StoredMediaImage | null;
}

export type SiteSettingsModel = Model<SiteSettingsDocument>;

export const SiteSettingsDestination = {
  name: SiteSettingsDocument.name,
  schema: createSchema(SiteSettingsDocument),
};
