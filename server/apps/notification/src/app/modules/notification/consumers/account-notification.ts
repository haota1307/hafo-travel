import { isUUID } from 'class-validator';

import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';

export function accountNotification(
  command: CreateInAppNotificationDto,
  key: string,
): CreateInAppNotificationDto {
  if (
    !['PASSWORD_CHANGED', 'GOOGLE_LINKED'].includes(command.type) ||
    command.priority !== 'NORMAL' ||
    command.target.kind !== 'ACCOUNT' ||
    command.assigneeUserId ||
    command.recipientUserId !== key ||
    !isUUID(command.occurrenceId, 4) ||
    Object.keys(command.data).length !== 0
  ) {
    throw new Error('Invalid account notification');
  }

  return {
    ...command,
    target: { kind: 'ACCOUNT', id: key },
    data: {},
  };
}
