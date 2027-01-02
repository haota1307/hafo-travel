import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Put,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { UpdateSiteSettingsRequestDto } from '@common/interfaces/gateway/site-settings/site-settings-request.dto';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';

@ApiTags('Site settings')
@Controller('site-settings')
export class SiteSettingsController implements OnModuleInit {
  private identity: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  @Get()
  @Authorization({ secured: false })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read the public website settings' })
  get(@ReadGrpcContext() grpcContext: GrpcReadContext) {
    return requestGrpcRead(this.identity.getSiteSettings, {}, grpcContext).pipe(
      map(({ settings }) => {
        if (!settings) {
          return null;
        }

        const { version, values, logo, favicon, sharingImage } = settings;

        return { version, values, logo, favicon, sharingImage };
      }),
    );
  }

  @Get('admin')
  @Authorization({ secured: true })
  @Permissions([PERMISSION.UI_DASHBOARD_SITE_SETTINGS])
  @Header('Cache-Control', 'no-store')
  admin(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.identity.getSiteSettings, {}, context).pipe(
      map(({ settings }) => settings ?? null),
    );
  }

  @Put()
  @Authorization({ secured: true })
  @Permissions([
    PERMISSION.UI_DASHBOARD_SITE_SETTINGS,
    PERMISSION.SITE_SETTINGS_UPDATE,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Update website settings' })
  update(
    @Body() request: UpdateSiteSettingsRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    const {
      version,
      values,
      logoMediaId,
      faviconMediaId,
      sharingImageMediaId,
    } = request;

    return requestGrpc(
      this.identity.updateSiteSettings,
      {
        version,
        values,
        logoMediaId,
        faviconMediaId,
        sharingImageMediaId,
        assistant: request.assistant,
        actorUserId: actor.userId,
      },
      { processId },
    );
  }
}
