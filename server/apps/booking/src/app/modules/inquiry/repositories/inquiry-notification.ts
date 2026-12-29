import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';

import type { InquiryEntity } from '@common/entities/inquiry.entity';
import type { NotificationWorkDto } from '@common/interfaces/kafka/in-app-notification.dto';
import {
  enqueueNotification,
  nextNotificationVersion,
} from '@common/notification-delivery/postgres';
import type { BookingAuditContext } from '@booking/common/booking-audit';

const inquiryEvents = {
  ASSIGN: 'INQUIRY_ASSIGNED',
  UNASSIGN: 'INQUIRY_UNASSIGNED',
  OPEN: 'INQUIRY_CREATED',
  REMIND: 'INQUIRY_FOLLOW_UP',
  COMPLETE: 'INQUIRY_CLOSED',
  RESCHEDULE: 'INQUIRY_RESCHEDULED',
};

export async function notifyInquiry(
  manager: EntityManager,
  inquiry: Pick<InquiryEntity, 'id' | 'name' | 'ownerUserId'>,
  action: NotificationWorkDto['action'],
  context: BookingAuditContext,
) {
  const version = await nextNotificationVersion(manager);

  await enqueueNotification(
    manager,
    {
      type: inquiryEvents[action],
      priority: 'NORMAL',
      occurrenceId: action === 'OPEN' ? inquiry.id : randomUUID(),
      occurredAt: (context.occurredAt ?? new Date()).toISOString(),
      actorUserId:
        context.actor.type === 'staff' ? context.actor.userId : undefined,
      assigneeUserId: inquiry.ownerUserId ?? undefined,
      target: { kind: 'INQUIRY', id: inquiry.id },
      data: { name: inquiry.name },
      work: { key: 'inquiry:' + inquiry.id, version, action },
    },
    context.processId,
  );
}
