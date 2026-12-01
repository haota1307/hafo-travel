import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class StoredMediaImage {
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

export const mediaImageSchema = SchemaFactory.createForClass(StoredMediaImage);
