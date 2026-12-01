import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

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

@Schema({ _id: false })
class SiteSettingsImage {
  @Prop({ type: String, required: true })
  mediaId: string;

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

const imageSchema = SchemaFactory.createForClass(SiteSettingsImage);

@Schema({ collection: 'site_settings' })
export class SiteSettingsDocument {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Number, required: true })
  version: number;

  @Prop({
    type: SchemaFactory.createForClass(SiteSettingsValues),
    required: true,
  })
  values: SiteSettingsValues;

  @Prop({ type: imageSchema, default: null })
  logo: SiteSettingsImage | null;

  @Prop({ type: imageSchema, default: null })
  favicon: SiteSettingsImage | null;

  @Prop({ type: imageSchema, default: null })
  sharingImage: SiteSettingsImage | null;
}

export type SiteSettingsModel = Model<SiteSettingsDocument>;

export const SiteSettingsDestination = {
  name: SiteSettingsDocument.name,
  schema: createSchema(SiteSettingsDocument),
};
