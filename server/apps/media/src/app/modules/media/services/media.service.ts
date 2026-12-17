import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isInt, isUUID } from 'class-validator';

import {
  MEDIA_IMAGE_FORMATS,
  MEDIA_UPLOAD_MAX_BYTES,
} from '@common/constants/media.constants';
import type {
  ConfirmUploadRequest,
  CreateUploadRequest,
  CreateUploadResponse,
  MediaImage,
} from '@common/interfaces/grpc/media/v1/media';
import type {
  MediaAsset,
  MediaImageMetadata,
} from '@common/schemas/media-asset.schema';
import { getProcessId } from '@common/utils/string.util';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import { mediaImageProfileMapper } from '@media/mappers/media-image.mapper';
import { CloudinaryProvider } from '@media/providers/cloudinary.provider';
import { MediaRepository } from '@media/repositories/media.repository';

@Injectable()
export class MediaService {
  constructor(
    private readonly mediaRepository: MediaRepository,
    private readonly cloudinaryProvider: CloudinaryProvider,
  ) {}

  async createUpload({
    actorUserId,
    mimeType,
    bytes,
  }: CreateUploadRequest): Promise<CreateUploadResponse> {
    const ownerUserId = this.requireActor(actorUserId);
    const expectedFormat = MEDIA_IMAGE_FORMATS.get(mimeType);

    if (!expectedFormat) {
      throw new BadRequestException('Unsupported image type');
    }
    if (!isInt(bytes) || bytes < 1 || bytes > MEDIA_UPLOAD_MAX_BYTES) {
      throw new BadRequestException('Invalid image size');
    }

    const mediaId = randomUUID();
    const publicId = `media/${mediaId}`;
    const upload = this.cloudinaryProvider.createUpload(
      publicId,
      expectedFormat,
    );

    await this.mediaRepository.createPending({
      mediaId,
      ownerUserId,
      publicId,
      expectedFormat,
    });

    return { mediaId, ...upload };
  }

  async confirmUpload(
    request: ConfirmUploadRequest,
    context: GrpcCallContext,
  ): Promise<MediaImage> {
    const mediaId = this.requireMediaId(request.mediaId);
    const ownerUserId = this.requireActor(request.actorUserId);
    const asset = await this.mediaRepository.getById(mediaId);

    if (!asset || asset.ownerUserId !== ownerUserId) {
      throw new NotFoundException('Media upload not found');
    }
    if (asset.status === 'ready') {
      return this.readyImage(asset);
    }

    let image: MediaImageMetadata;

    try {
      image = await this.cloudinaryProvider.getImage(asset.publicId, context);
    } catch (error) {
      const latest = await this.mediaRepository.getById(mediaId);

      if (latest?.status === 'ready' && latest.ownerUserId === ownerUserId) {
        return this.readyImage(latest);
      }

      throw error;
    }

    if (
      image.format !== asset.expectedFormat ||
      image.bytes > MEDIA_UPLOAD_MAX_BYTES
    ) {
      throw new BadRequestException(
        'Uploaded image has an invalid format or size',
      );
    }

    const ready = await this.mediaRepository.markReady(
      mediaId,
      ownerUserId,
      image,
      context.processId ?? getProcessId(),
    );

    return this.readyImage(
      ready ?? (await this.mediaRepository.getById(mediaId)),
    );
  }

  async getMediaById(id: string): Promise<MediaImage> {
    const mediaId = this.requireMediaId(id);
    const asset = await this.mediaRepository.getById(mediaId);

    return this.readyImage(asset);
  }

  private requireActor(actorUserId: string) {
    const ownerUserId = actorUserId?.trim();

    if (!ownerUserId) {
      throw new BadRequestException('A media owner is required');
    }

    return ownerUserId;
  }

  private requireMediaId(mediaId: string) {
    if (!isUUID(mediaId, '4')) {
      throw new BadRequestException('Invalid media ID');
    }

    return mediaId.toLowerCase();
  }

  private readyImage(asset: MediaAsset | null): MediaImage {
    if (asset?.status !== 'ready' || !asset.image) {
      throw new NotFoundException('Media image not found');
    }

    return mediaImageProfileMapper(asset.mediaId, asset.image);
  }
}
