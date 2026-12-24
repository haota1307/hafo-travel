import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  type OnModuleInit,
  Param,
  Post,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogIdDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  DepartureNotificationIdDto,
  PreviewDepartureNotificationsDto,
  QueueDepartureNotificationsDto,
  RetryDepartureNotificationDto,
} from '@common/interfaces/gateway/booking/departure-notification.dto';
import {
  DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
  type DepartureNotificationsServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpcData,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const readPermissions = [
  PERMISSION.UI_DASHBOARD_DEPARTURE_OPERATIONS,
  PERMISSION.DEPARTURE_OPERATION_GET_ALL,
  PERMISSION.DEPARTURE_OPERATION_GET_DETAIL,
];

const notifyPermissions = [
  ...readPermissions,
  PERMISSION.DEPARTURE_OPERATION_NOTIFY,
];

@ApiTags('Departure notifications')
@Authorization({ secured: true })
@Controller('departure-operations/:id/notifications')
export class DepartureNotificationsController implements OnModuleInit {
  private notifications: DepartureNotificationsServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.notifications =
      this.bookingClient.getService<DepartureNotificationsServiceClient>(
        DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
      );
  }

  @Post('preview')
  @Permissions(notifyPermissions)
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Preview departure notification emails' })
  preview(
    @Param() { id }: CatalogIdDto,
    @Body() { kind, note }: PreviewDepartureNotificationsDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.notifications.previewDepartureNotifications,
      { id, kind, note },
      context,
    );
  }

  @Post()
  @Permissions(notifyPermissions)
  @ApiOperation({ summary: 'Queue selected departure notification emails' })
  queue(
    @Param() { id }: CatalogIdDto,
    @Body()
    { requestId, kind, note, selections }: QueueDepartureNotificationsDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcData(
      this.notifications.queueDepartureNotifications,
      { id, requestId, kind, note, selections, actorUserId: actor.userId },
      context,
    );
  }

  @Get()
  @Permissions(readPermissions)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List departure notification delivery history' })
  list(
    @Param() { id }: CatalogIdDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.notifications.listDepartureNotifications,
      { id, locale: 'vi' },
      context,
    );
  }

  @Post('retry-cancellations')
  @Permissions([...readPermissions, PERMISSION.DEPARTURE_OPERATION_UPDATE])
  @ApiOperation({ summary: 'Retry failed departure cancellation emails' })
  retryCancellations(
    @Param() { id }: CatalogIdDto,
    @Body() { requestId }: RetryDepartureNotificationDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcData(
      this.notifications.retryDepartureNotification,
      {
        id,
        requestId,
        notificationId: '',
        retryCancellations: true,
        actorUserId: actor.userId,
      },
      context,
    );
  }

  @Post(':notificationId/retry')
  @Permissions(notifyPermissions)
  @ApiOperation({ summary: 'Retry one failed departure notification email' })
  retry(
    @Param() { id, notificationId }: DepartureNotificationIdDto,
    @Body() { requestId }: RetryDepartureNotificationDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcData(
      this.notifications.retryDepartureNotification,
      { id, notificationId, requestId, actorUserId: actor.userId },
      context,
    );
  }
}
