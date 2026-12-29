import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isUUID } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { MEDIA_CONFIRMATION_RETRY_STATUSES } from '@common/constants/media.constants';
import type {
  TourImage,
  TourPage,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import {
  type GrpcCallContext,
  requestGrpcReadData,
} from '@common/utils/rpc.util';

import { tourAssets } from '@booking/catalog/data/tour-assets';

@Injectable()
export class TourMediaService implements OnModuleInit {
  private media: MediaServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.MEDIA_SERVICE)
    private readonly mediaClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.media =
      this.mediaClient.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  async resolve(page: TourPage, context: GrpcCallContext): Promise<TourPage> {
    const loaded = new Map<string, Promise<TourImage>>();
    const resolveImage = async (image: TourImage): Promise<TourImage> => {
      const { asset, mediaId } = image;

      if (asset && !mediaId && tourAssets.has(asset)) {
        return { asset };
      }
      if (asset || !mediaId || !isUUID(mediaId, '4')) {
        throw new BadRequestException('TOUR_IMAGE_INVALID');
      }

      const id = mediaId.toLowerCase();
      const existing = loaded.get(id);

      if (existing) {
        return existing;
      }

      const result = this.getMedia(id, context);
      loaded.set(id, result);

      return result;
    };

    const resolveOptional = (image: TourImage | undefined) =>
      image ? resolveImage(image) : undefined;
    const [images, coverImage, food, team, meeting, blocks] = await Promise.all(
      [
        Promise.all(page.images.map(resolveImage)),
        resolveOptional(page.coverImage),
        page.food && Promise.all(page.food.images.map(resolveImage)),
        Promise.all(
          page.team.map(async (member) => ({
            ...member,
            image: await resolveOptional(member.image),
          })),
        ),
        resolveOptional(page.meeting?.image),
        page.layout &&
          Promise.all(
            page.layout.blocks.map(async (block) => ({
              ...block,
              images: await Promise.all(block.images.map(resolveImage)),
            })),
          ),
      ],
    );

    return {
      ...page,
      images,
      coverImage,
      food: page.food && { ...page.food, images: food ?? [] },
      team,
      meeting: page.meeting && { ...page.meeting, image: meeting },
      layout: page.layout && { ...page.layout, blocks: blocks ?? [] },
    };
  }

  async confirmReviewImage(
    mediaId: string,
    actorUserId: string,
    context: GrpcCallContext,
  ) {
    try {
      const { url, format } = await requestGrpcReadData(
        this.media.confirmUpload,
        { mediaId, actorUserId },
        { ...context, retryStatuses: MEDIA_CONFIRMATION_RETRY_STATUSES },
      );

      if (!['jpg', 'png', 'webp'].includes(format)) {
        throw new BadRequestException('TOUR_IMAGE_INVALID');
      }

      return { mediaId, url };
    } catch (error) {
      if (
        error instanceof HttpException &&
        error.getStatus() === HttpStatus.NOT_FOUND
      ) {
        throw new BadRequestException('TOUR_IMAGE_NOT_READY');
      }

      throw error;
    }
  }

  async getMedia(mediaId: string, context: GrpcCallContext) {
    try {
      const { url, width, height } = await requestGrpcReadData(
        this.media.getMediaById,
        { mediaId },
        context,
      );

      return { mediaId, url, width, height };
    } catch (error) {
      if (
        error instanceof HttpException &&
        error.getStatus() === HttpStatus.NOT_FOUND
      ) {
        throw new BadRequestException('TOUR_IMAGE_NOT_READY');
      }

      throw error;
    }
  }
}
