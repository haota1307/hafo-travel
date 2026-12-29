import http from "@/lib/http";

import { getMediaFileMimeType } from "./media-file";
import { MediaImageSchema, MediaUploadSchema } from "./media.schema";

export class MediaConfirmationError extends Error {
  constructor(
    public readonly mediaId: string,
    cause: unknown,
  ) {
    super("Could not confirm media upload", { cause });
    this.name = "MediaConfirmationError";
  }
}

const mediaPath = "/media/uploads";

async function uploadFile(file: File, path: string) {
  const { payload } = await http.post(path, {
    mimeType: getMediaFileMimeType(file),
    bytes: file.size,
  });
  const { mediaId, uploadUrl, fields } = MediaUploadSchema.parse(payload);
  const body = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    body.append(name, value);
  }

  body.append("file", file);

  await http.post(uploadUrl, body, {
    credentials: "omit",
    redirect: "error",
  });

  return mediaId;
}

export const mediaApiRequest = {
  uploadReviewPhoto(file: File) {
    return uploadFile(file, "/media/reviews/uploads");
  },

  uploadAvatar(file: File) {
    return uploadFile(file, "/media/avatar/uploads");
  },

  async upload(file: File) {
    const mediaId = await uploadFile(file, mediaPath);

    return mediaApiRequest.confirmUpload(mediaId);
  },

  async confirmUpload(mediaId: string) {
    try {
      const { payload } = await http.post(
        `${mediaPath}/${encodeURIComponent(mediaId)}/confirm`,
      );

      return MediaImageSchema.parse(payload);
    } catch (error) {
      throw new MediaConfirmationError(mediaId, error);
    }
  },
};
