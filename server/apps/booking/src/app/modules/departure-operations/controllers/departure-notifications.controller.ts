import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  DEPARTURE_NOTIFICATIONS_SERVICE_METHODS,
  DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
  type DepartureIdRequest,
  type DepartureNotificationPreview,
  type PreviewDepartureNotificationsRequest,
  type QueueDepartureNotificationsRequest,
  type QueueDepartureNotificationsResponse,
  type RetryDepartureNotificationRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { grpcCallContext } from '@common/utils/rpc.util';

import { DepartureNotificationsService } from '@booking/departure-operations/services/departure-notifications.service';

@Controller()
export class DepartureNotificationsRpcController {
  constructor(private readonly notifications: DepartureNotificationsService) {}

  @GrpcMethod(
    DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
    DEPARTURE_NOTIFICATIONS_SERVICE_METHODS.PREVIEW_DEPARTURE_NOTIFICATIONS,
  )
  preview(
    request: PreviewDepartureNotificationsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      PreviewDepartureNotificationsRequest,
      DepartureNotificationPreview
    >,
  ) {
    return this.notifications.preview(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
    DEPARTURE_NOTIFICATIONS_SERVICE_METHODS.QUEUE_DEPARTURE_NOTIFICATIONS,
  )
  queue(
    request: QueueDepartureNotificationsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      QueueDepartureNotificationsRequest,
      QueueDepartureNotificationsResponse
    >,
  ) {
    return this.notifications.queue(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
    DEPARTURE_NOTIFICATIONS_SERVICE_METHODS.LIST_DEPARTURE_NOTIFICATIONS,
  )
  list({ id }: DepartureIdRequest) {
    return this.notifications.list(id);
  }

  @GrpcMethod(
    DEPARTURE_NOTIFICATIONS_SERVICE_NAME,
    DEPARTURE_NOTIFICATIONS_SERVICE_METHODS.RETRY_DEPARTURE_NOTIFICATION,
  )
  retry(
    request: RetryDepartureNotificationRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      RetryDepartureNotificationRequest,
      QueueDepartureNotificationsResponse
    >,
  ) {
    return this.notifications.retry(request, grpcCallContext(metadata, call));
  }
}
