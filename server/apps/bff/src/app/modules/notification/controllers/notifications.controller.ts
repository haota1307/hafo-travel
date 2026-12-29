import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  ValidationPipe,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  ListNotificationsDto,
  NotificationPreferencesDto,
  SetNotificationReadDto,
} from '@common/interfaces/gateway/notification/notification-request.dto';
import {
  NOTIFICATION_SERVICE_NAME,
  type NotificationServiceClient,
} from '@common/interfaces/grpc/notification/v1/notification';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

@ApiTags('Notifications')
@Authorization({ secured: true })
@Controller('notifications')
export class NotificationsController implements OnModuleInit {
  private notifications: NotificationServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.NOTIFICATION_SERVICE)
    private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.notifications = this.client.getService<NotificationServiceClient>(
      NOTIFICATION_SERVICE_NAME,
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Query() query: ListNotificationsDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.notifications.listNotifications,
      { ...query, userId: actor.userId },
      context,
    ).pipe(
      map((result) => ({
        ...result,
        items: result.items.map((item) => ({
          ...item,
          readAt: item.readAt ?? null,
        })),
      })),
    );
  }

  @Get('preferences')
  @Header('Cache-Control', 'no-store')
  preferences(
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.notifications.getNotificationPreferences,
      { userId: actor.userId },
      context,
    );
  }

  @Put('preferences')
  @Header('Cache-Control', 'no-store')
  savePreferences(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    preferences: NotificationPreferencesDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.notifications.saveNotificationPreferences,
      { userId: actor.userId, preferences },
      { processId },
    );
  }

  @Patch(':id/read')
  @Header('Cache-Control', 'no-store')
  setRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { read }: SetNotificationReadDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.notifications.setNotificationRead,
      { userId: actor.userId, id, read },
      { processId },
    );
  }

  @Patch('read')
  readAll(
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.notifications.updateNotificationHistory,
      { userId: actor.userId, action: 'READ_ALL' },
      { processId },
    );
  }

  @Delete('read')
  deleteRead(
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.notifications.updateNotificationHistory,
      { userId: actor.userId, action: 'DELETE_READ' },
      { processId },
    );
  }

  @Delete(':id')
  deleteOne(
    @Param('id', ParseUUIDPipe) id: string,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.notifications.updateNotificationHistory,
      { userId: actor.userId, action: 'DELETE_ONE', id },
      { processId },
    );
  }
}
