import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  NOTIFICATION_SERVICE_NAME,
  NOTIFICATION_SERVICE_METHODS,
  type GetNotificationPreferencesRequest,
  type SaveNotificationPreferencesRequest,
  type ListNotificationsRequest,
  type SetNotificationReadRequest,
  type UpdateNotificationHistoryRequest,
} from '@common/interfaces/grpc/notification/v1/notification';
import { grpcCallContext } from '@common/utils/rpc.util';
import { InboxService } from '@notification/services/inbox.service';

@Controller()
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @GrpcMethod(
    NOTIFICATION_SERVICE_NAME,
    NOTIFICATION_SERVICE_METHODS.GET_NOTIFICATION_PREFERENCES,
  )
  getNotificationPreferences(request: GetNotificationPreferencesRequest) {
    return this.inbox.preferences(request.userId);
  }

  @GrpcMethod(
    NOTIFICATION_SERVICE_NAME,
    NOTIFICATION_SERVICE_METHODS.SAVE_NOTIFICATION_PREFERENCES,
  )
  saveNotificationPreferences(request: SaveNotificationPreferencesRequest) {
    return this.inbox.savePreferences(request);
  }

  @GrpcMethod(
    NOTIFICATION_SERVICE_NAME,
    NOTIFICATION_SERVICE_METHODS.LIST_NOTIFICATIONS,
  )
  listNotifications(
    request: ListNotificationsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<ListNotificationsRequest, unknown>,
  ) {
    return this.inbox.list(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    NOTIFICATION_SERVICE_NAME,
    NOTIFICATION_SERVICE_METHODS.SET_NOTIFICATION_READ,
  )
  setNotificationRead(
    request: SetNotificationReadRequest,
    metadata: Metadata,
    call: ServerUnaryCall<SetNotificationReadRequest, unknown>,
  ) {
    return this.inbox.updateHistory(
      { ...request, action: request.read ? 'READ' : 'UNREAD' },
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    NOTIFICATION_SERVICE_NAME,
    NOTIFICATION_SERVICE_METHODS.UPDATE_NOTIFICATION_HISTORY,
  )
  updateNotificationHistory(
    request: UpdateNotificationHistoryRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateNotificationHistoryRequest, unknown>,
  ) {
    return this.inbox.updateHistory(request, grpcCallContext(metadata, call));
  }
}
