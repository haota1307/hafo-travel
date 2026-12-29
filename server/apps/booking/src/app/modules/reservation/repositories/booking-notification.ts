import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import {
  enqueueNotification,
  nextNotificationVersion,
} from '@common/notification-delivery/postgres';

export async function notifyBookingOwner(
  manager: EntityManager,
  booking: Pick<Booking, 'id' | 'code' | 'customerUserId'>,
  event: {
    type: string;
    occurredAt: Date;
    occurrenceId?: string;
    data?: Record<string, string>;
    payment?: boolean;
    targetKind?: string;
    priority?: CreateInAppNotificationDto['priority'];
    actorUserId?: string;
    processId?: string;
  },
) {
  if (!booking.customerUserId) {
    return;
  }

  await enqueueNotification(
    manager,
    {
      type: event.type,
      priority: event.priority ?? 'NORMAL',
      occurredAt: event.occurredAt.toISOString(),
      occurrenceId: event.occurrenceId ?? booking.id,
      actorUserId: event.actorUserId,
      recipientUserId: booking.customerUserId,
      target: {
        kind:
          event.targetKind ??
          (event.payment ? 'CUSTOMER_PAYMENT' : 'CUSTOMER_BOOKING'),
        id: booking.id,
      },
      data: { bookingCode: booking.code, ...event.data },
    },
    event.processId,
  );
}

export async function notifyBookingRequest(
  manager: EntityManager,
  booking: Booking,
  request: { id: string; type: string; status: string; preserved?: boolean },
  now: Date,
  actorUserId?: string,
  processId?: string,
) {
  const pending = request.status === 'pending';
  const kind =
    request.type === 'cancellation'
      ? 'BOOKING_CANCELLATION'
      : 'BOOKING_DEPARTURE';

  if (!request.preserved) {
    await enqueueNotification(
      manager,
      {
        type: kind + (pending ? '_REQUESTED' : '_CLOSED'),
        priority: 'NORMAL',
        occurredAt: now.toISOString(),
        occurrenceId: request.id,
        actorUserId,
        target: { kind, id: booking.id },
        work: {
          key: 'booking-request:' + request.id,
          version: await nextNotificationVersion(manager),
          action: pending ? 'OPEN' : 'COMPLETE',
        },
        data: { bookingCode: booking.code, requestId: request.id },
      },
      processId,
    );
  }

  if (request.status === 'rejected' || request.status === 'expired') {
    await notifyBookingOwner(manager, booking, {
      type: kind + '_' + request.status.toUpperCase(),
      occurredAt: now,
      occurrenceId: request.id,
      data: { requestId: request.id },
      actorUserId,
      processId,
    });
  }
}

export async function syncRefundWork(
  manager: EntityManager,
  booking: Booking,
  now: Date,
  processId?: string,
  actorUserId?: string,
  allowOpen = true,
) {
  const required = (booking.refundableVnd ?? 0) > 0;

  if (required && !allowOpen) {
    return;
  }

  const [change] = await manager.query<{ booking_id: string }[]>(
    required
      ? 'INSERT INTO booking_refund_work(booking_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING booking_id'
      : 'WITH closed AS (DELETE FROM booking_refund_work WHERE booking_id=$1 RETURNING booking_id) SELECT * FROM closed',
    [booking.id],
  );

  if (!change) {
    return;
  }

  const [task] = required
    ? await manager.query<{ operatorId: string }[]>(
        "SELECT operator_id AS \"operatorId\" FROM departure_tasks WHERE booking_id=$1 AND departure_id=$2 AND status<>'completed' AND kind='refund' LIMIT 1",
        [booking.id, booking.departureId],
      )
    : [];

  await enqueueNotification(
    manager,
    {
      type: required ? 'REFUND_REQUIRED' : 'REFUND_COMPLETED',
      priority: 'ATTENTION',
      target: { kind: 'BOOKING_REFUND', id: booking.id },
      data: { bookingCode: booking.code },
      occurredAt: now.toISOString(),
      occurrenceId: randomUUID(),
      actorUserId,
      assigneeUserId: task?.operatorId,
      work: {
        key: 'refund:' + booking.id,
        version: await nextNotificationVersion(manager),
        action: required ? 'OPEN' : 'COMPLETE',
      },
    },
    processId,
  );
}
