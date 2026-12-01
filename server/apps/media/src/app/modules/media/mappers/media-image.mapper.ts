import type { MediaImage } from '@common/interfaces/grpc/media/v1/media';
import type { MediaImageMetadata } from '@common/schemas/media-asset.schema';

export function mediaImageProfileMapper(
  mediaId: string,
  { url, format, bytes, width, height }: MediaImageMetadata,
): MediaImage {
  return { mediaId, url, format, bytes, width, height };
}
