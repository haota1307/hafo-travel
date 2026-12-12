import { Schema } from 'mongoose';

export const websiteContentSchema = new Schema(
  {
    _id: { type: String, required: true },
    key: { type: String, required: true, unique: true },
    kind: { type: String, required: true },
    path: { type: String, default: '' },
    ownerId: { type: String, default: null },
    archived: { type: Boolean, default: false },
    revision: { type: Number, default: 0 },
    reservations: { type: [String], default: [] },
    translations: { type: Schema.Types.Mixed, default: {} },
  },
  { collection: 'website_content', timestamps: true, versionKey: false },
);
websiteContentSchema.index(
  { reservations: 1 },
  {
    unique: true,
    partialFilterExpression: { reservations: { $type: 'string' } },
  },
);

export const websiteContentModel = {
  name: 'WebsiteContent',
  schema: websiteContentSchema,
};

const websiteContentCreateSchema = new Schema(
  {
    _id: { type: String, required: true },
    token: { type: String, required: true },
    fingerprint: { type: String, required: true },
    response: { type: Schema.Types.Mixed },
    leaseUntil: { type: Date, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { collection: 'website_content_creates', versionKey: false },
);

export const websiteContentCreateModel = {
  name: 'WebsiteContentCreate',
  schema: websiteContentCreateSchema,
};
