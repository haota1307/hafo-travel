import type { MediaImage } from "./media.schema";

export const mediaUploadMaxBytes = 10_000_000;

export const mediaImageMimeType = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/vnd.microsoft.icon",
} as const satisfies Record<MediaImage["format"], string>;

export function getMediaFileMimeType(file: File) {
  if (
    file.type === "image/x-icon" ||
    ((!file.type || file.type === "application/octet-stream") &&
      file.name.toLowerCase().endsWith(".ico"))
  ) {
    return mediaImageMimeType.ico;
  }

  return file.type;
}
