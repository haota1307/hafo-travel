import { z } from "zod";

export const MediaImageSchema = z.object({
  mediaId: z.uuidv4(),
  url: z.url({ protocol: /^https$/ }),
  format: z.enum(["jpg", "png", "webp", "svg", "ico"]),
  bytes: z.int().positive(),
  width: z.int().positive(),
  height: z.int().positive(),
});

export type MediaImage = z.infer<typeof MediaImageSchema>;

export const MediaUploadSchema = z.object({
  mediaId: z.uuidv4(),
  uploadUrl: z.url({ protocol: /^https$/, hostname: /^api\.cloudinary\.com$/ }),
  fields: z.record(z.string(), z.string()),
});
