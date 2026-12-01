export const MEDIA_UPLOAD_MAX_BYTES = 10_000_000;

export const MEDIA_IMAGE_FORMATS: ReadonlyMap<string, string> = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export const MEDIA_IMAGE_MIME_TYPES = [...MEDIA_IMAGE_FORMATS.keys()];
