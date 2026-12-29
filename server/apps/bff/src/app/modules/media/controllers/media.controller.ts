import {
  Body,
  ForbiddenException,
  BadRequestException,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  DASHBOARD_PERMISSIONS,
  PERMISSION,
  ROLE,
} from '@common/constants/enum/role.enum';
import { MEDIA_CONFIRMATION_RETRY_STATUSES } from '@common/constants/media.constants';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CreateMediaUploadRequestDto } from '@common/interfaces/gateway/media/media-request.dto';
import {
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';

@ApiTags('Media')
@Authorization({ secured: true })
@Controller('media')
export class MediaController implements OnModuleInit {
  private media: MediaServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.MEDIA_SERVICE)
    private readonly mediaClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.media =
      this.mediaClient.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  @Post('avatar/uploads')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Create an avatar upload for a customer or dashboard user',
  })
  createAvatarUpload(
    @Body() body: CreateMediaUploadRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (
      actor.role.name !== ROLE.CLIENT &&
      !DASHBOARD_PERMISSIONS.some((permission) =>
        actor.permissions.includes(permission),
      )
    ) {
      throw new ForbiddenException();
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(body.mimeType)) {
      throw new BadRequestException('Unsupported avatar format');
    }

    return this.createUpload(body, actor, processId);
  }

  @Post('reviews/uploads')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a customer review image upload' })
  createReviewUpload(
    @Body() body: CreateMediaUploadRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (actor.role.name !== ROLE.CLIENT) {
      throw new ForbiddenException();
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(body.mimeType)) {
      throw new BadRequestException('Unsupported review photo format');
    }

    return this.createUpload(body, actor, processId);
  }

  @Post('uploads')
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.MEDIA_UPLOAD])
  @ApiOperation({ summary: 'Create a signed image upload' })
  createUpload(
    @Body() { mimeType, bytes }: CreateMediaUploadRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.media.createUpload,
      { actorUserId: actor.userId, mimeType, bytes },
      { processId },
    );
  }

  @Post('uploads/:mediaId/confirm')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.MEDIA_UPLOAD])
  @ApiOperation({ summary: 'Confirm a signed image upload' })
  confirmUpload(
    @Param('mediaId', new ParseUUIDPipe({ version: '4' })) mediaId: string,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.media.confirmUpload,
      { mediaId: mediaId.toLowerCase(), actorUserId: actor.userId },
      {
        ...context,
        maxRetries: context.maxRetries === 0 ? 0 : 2,
        retryStatuses: MEDIA_CONFIRMATION_RETRY_STATUSES,
      },
    );
  }

  @Get(':mediaId')
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.MEDIA_GET_BY_ID])
  @ApiOperation({ summary: 'Get a confirmed image' })
  getById(
    @Param('mediaId', new ParseUUIDPipe({ version: '4' })) mediaId: string,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.media.getMediaById,
      { mediaId: mediaId.toLowerCase() },
      grpcContext,
    );
  }
}
