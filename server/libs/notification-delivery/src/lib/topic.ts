import { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import { defineKafkaTopic } from '@common/kafka';

export const createInAppNotification = defineKafkaTopic(
  'notification.command.create-in-app.v1',
  'command',
  CreateInAppNotificationDto,
  'notification',
);
