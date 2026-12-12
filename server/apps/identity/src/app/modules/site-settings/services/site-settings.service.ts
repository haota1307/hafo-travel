import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { CODE_ERROR } from '@common/constants/enum/code-error.enum';
import type { UpdateSiteSettingsRequest } from '@common/interfaces/grpc/identity/v1/identity';
import {
  type MediaImage,
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';
import {
  type GrpcCallContext,
  requestGrpcReadData,
} from '@common/utils/rpc.util';

import { SiteSettingsRepository } from '@identity/site-settings/repositories/site-settings.repository';

@Injectable()
export class SiteSettingsService implements OnModuleInit {
  private media: MediaServiceClient;

  constructor(
    private readonly settingsRepository: SiteSettingsRepository,
    @Inject(GRPC_SERVICES.MEDIA_SERVICE)
    private readonly mediaClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.media =
      this.mediaClient.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  get() {
    return this.settingsRepository.get();
  }

  async update(
    {
      values,
      version,
      logoMediaId,
      faviconMediaId,
      sharingImageMediaId,
    }: UpdateSiteSettingsRequest,
    context: GrpcCallContext,
  ) {
    if (!values?.name.trim()) {
      throw new BadRequestException('Invalid website settings');
    }

    const current = await this.settingsRepository.get();

    if (version !== (current?.version ?? 0)) {
      throw new ConflictException(CODE_ERROR.SITE_SETTINGS_CHANGED);
    }

    const [logo, favicon, sharingImage] = await Promise.all([
      this.resolveImage(logoMediaId, current?.logo, context),
      this.resolveImage(faviconMediaId, current?.favicon, context),
      this.resolveImage(sharingImageMediaId, current?.sharingImage, context),
    ]);

    if (logo?.format === 'ico') {
      throw new BadRequestException(CODE_ERROR.SITE_SETTINGS_LOGO_FORMAT);
    }
    if (sharingImage?.format === 'svg' || sharingImage?.format === 'ico') {
      throw new BadRequestException(
        CODE_ERROR.SITE_SETTINGS_SHARING_IMAGE_FORMAT,
      );
    }

    try {
      const updated = await this.settingsRepository.update(version, {
        values,
        logo,
        favicon,
        sharingImage,
      });

      if (updated) {
        return updated;
      }
    } catch (error) {
      if (version !== 0 || !isMongoDuplicateKeyError(error)) {
        throw error;
      }
    }

    throw new ConflictException(CODE_ERROR.SITE_SETTINGS_CHANGED);
  }

  private async resolveImage(
    mediaId: string,
    existing: MediaImage | null | undefined,
    context: GrpcCallContext,
  ) {
    if (!mediaId) {
      return null;
    }

    const id = mediaId.toLowerCase();

    if (existing?.mediaId === id) {
      return existing;
    }

    try {
      return await requestGrpcReadData(
        this.media.getMediaById,
        { mediaId: id },
        context,
      );
    } catch (error) {
      if (
        error instanceof HttpException &&
        error.getStatus() === HttpStatus.NOT_FOUND
      ) {
        throw new BadRequestException(CODE_ERROR.SITE_SETTINGS_IMAGE_NOT_READY);
      }

      throw error;
    }
  }
}
