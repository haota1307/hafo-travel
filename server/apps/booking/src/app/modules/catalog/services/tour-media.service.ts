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

import { locales, type TourLocale } from '@booking/catalog/catalog.constants';

import seed from '../../../../../migrations/data/tours.json';

type SeedTourMedia = Pick<
  TourPage,
  'images' | 'coverImage' | 'food' | 'team' | 'meeting'
>;

const seedTours: { locales: Record<TourLocale, SeedTourMedia> }[] = seed;

const seedAssets = new Set(
  seedTours.flatMap(({ locales: content }) =>
    locales.flatMap((locale) => {
      const { images, coverImage, food, team, meeting } = content[locale];

      return [
        coverImage,
        ...images,
        ...(food?.images ?? []),
        ...team.map(({ image }) => image),
        meeting?.image,
      ].flatMap((image) => (image?.asset ? [image.asset] : []));
    }),
  ),
);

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

      if (asset && !mediaId && seedAssets.has(asset)) {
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

  private async getMedia(mediaId: string, context: GrpcCallContext) {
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
