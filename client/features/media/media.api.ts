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

export const mediaApiRequest = {
  async upload(file: File) {
    const { payload } = await http.post(mediaPath, {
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
