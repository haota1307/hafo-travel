import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  type GetSiteSettingsResponse,
  type SiteSettings,
  type UpdateSiteSettingsRequest,
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
} from '@common/interfaces/grpc/identity/v1/identity';
import { grpcCallContext } from '@common/utils/rpc.util';

import { siteSettingsProfileMapper } from '@identity/site-settings/mappers/site-settings.mapper';
import { SiteSettingsService } from '@identity/site-settings/services/site-settings.service';

@Controller()
export class SiteSettingsController {
  constructor(private readonly siteSettingsService: SiteSettingsService) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.GET_SITE_SETTINGS)
  async getSiteSettings(): Promise<GetSiteSettingsResponse> {
    const settings = await this.siteSettingsService.get();

    return {
      settings: settings ? siteSettingsProfileMapper(settings) : undefined,
    };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.UPDATE_SITE_SETTINGS,
  )
  async updateSiteSettings(
    request: UpdateSiteSettingsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateSiteSettingsRequest, SiteSettings>,
  ): Promise<SiteSettings> {
    const settings = await this.siteSettingsService.update(
      request,
      grpcCallContext(metadata, call),
    );

    return siteSettingsProfileMapper(settings);
  }
}
