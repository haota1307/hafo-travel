import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  ListNotificationsRequest,
  SaveNotificationPreferencesRequest,
  UpdateNotificationHistoryRequest,
} from '@common/interfaces/grpc/notification/v1/notification';
import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import type { KafkaMessageContext } from '@common/kafka';
import {
  requestGrpcReadData,
  type GrpcCallContext,
} from '@common/utils/rpc.util';
import { InboxRepository } from '@notification/repositories/inbox.repository';
import { deliversWork } from '@notification/repositories/notification-work';
import { NotificationPublisher } from '@notification/services/notification-publisher';
import {
  StaffRecipients,
  staffTargetKinds,
} from '@notification/services/staff-recipients';

@Injectable()
export class InboxService implements OnModuleInit {
  private bookings: BookingServiceClient;

  constructor(
    private readonly inbox: InboxRepository,
    private readonly staff: StaffRecipients,
    private readonly updates: NotificationPublisher,
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  async receive(
    command: CreateInAppNotificationDto,
    { messageId, source, processId }: KafkaMessageContext['metadata'],
  ) {
    const { recipientUserId, type, occurrenceId, target, data } = command;

    if (recipientUserId && type.endsWith('_REMINDER')) {
      const { eligible } = await requestGrpcReadData(
        this.bookings.checkBookingReminder,
        {
          type,
          occurrenceId,
          bookingId: target.id,
          customerUserId: recipientUserId,
          deadline: data.deadline ?? '',
          meetingDate: data.meetingDate ?? '',
          meetingTime: data.meetingTime ?? '',
          locationName: data.locationName ?? '',
        },
        { processId, retryOwned: true },
      );

      if (!eligible) {
        return;
      }
    }

    const recipients = !deliversWork(command)
      ? []
      : recipientUserId
        ? [recipientUserId]
        : await this.staff.resolve(command, processId);
    const result = await this.inbox.create(
      messageId,
      source,
      command,
      recipients,
    );

    if (result) {
      const added = new Set(result.recipients);
      const changed = [...new Set(result.affected)].filter(
        (id) => !added.has(id),
      );

      await Promise.all([
        this.updates.publish(result.recipients, result.createdId),
        this.updates.publish(changed),
      ]);
    }
  }

  preferences(userId: string) {
    return this.inbox.preferences(userId);
  }

  async savePreferences(request: SaveNotificationPreferencesRequest) {
    const preferences = await this.inbox.savePreferences(request);
    await this.updates.publish([request.userId]);

    return preferences;
  }

  async list(request: ListNotificationsRequest, context: GrpcCallContext) {
    const hidden = await this.hiddenKinds(request.userId, context);

    return this.inbox.list(request, hidden);
  }

  async updateHistory(
    request: UpdateNotificationHistoryRequest,
    context: GrpcCallContext,
  ) {
    const hidden = await this.hiddenKinds(request.userId, context);
    const result = await this.inbox.updateHistory(request, hidden);
    await this.updates.publish([request.userId]);

    return result;
  }

  private async hiddenKinds(userId: string, context: GrpcCallContext) {
    if (!(await this.inbox.hasStaffItems(userId, staffTargetKinds))) {
      return staffTargetKinds;
    }

    return this.staff.hiddenKinds(userId, context);
  }
}
