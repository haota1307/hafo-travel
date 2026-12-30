import {
  enqueueNotification,
  nextNotificationVersion,
} from '@common/notification-delivery/postgres';
import {
  notifyBookingOwner,
  notifyBookingRequest,
} from '@booking/reservation/repositories/booking-notification';
import { notifyDepartureAssignment } from '@booking/departure-operations/repositories/departure-operator.repository';
import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { BookingSagaOptions } from '@booking/reservation/sagas/booking-saga.providers';
import type { EntityManager } from 'typeorm';

import { DEPARTURE_CANCELLATION_REASONS } from '@common/constants/departure-operation.constants';
import type { CancelDepartureRequest } from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { departureCode } from '@booking/departure/repositories/departure.expression';
import {
  getBooking,
  bookingReceiptBalance,
  bookingRefundBalance,
} from '@booking/reservation/repositories/booking-query';
import { saveCancellation } from '@booking/reservation/repositories/booking-cancellation';
import { rejectBookingCustomerRequest } from '@booking/reservation/repositories/booking-customer-requests';
import { finishBookingCustomerRequest } from '@booking/reservation/repositories/booking-customer-request-query';
import { getProcessId } from '@common/utils/string.util';
import {
  cancelObsoleteMeetingNotices,
  enqueueDepartureNotice,
} from './departure-notifications.repository';
import { appendDepartureOperationHistory } from './departure-operation-history.repository';

async function eligibleDeparture(
  manager: EntityManager,
  id: string,
  lock: boolean,
) {
  const [departure] = await manager.query<
    {
      code: string;
      status: string;
      operationStatus: string;
      hasDeparted: boolean;
    }[]
  >(
    `SELECT ${departureCode} AS code,status,operation_status AS "operationStatus",
EXISTS(SELECT 1 FROM departure_operation_history WHERE departure_id=$1 AND action='departure_confirmed') AS "hasDeparted"
FROM departures departure WHERE id=$1 AND deleted_at IS NULL ${lock ? 'FOR UPDATE' : ''}`,
    [id],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }
  if (
    departure.hasDeparted ||
    !['preparing', 'gathering'].includes(departure.operationStatus)
  ) {
    throw new ConflictException('DEPARTURE_CANCELLATION_UNAVAILABLE');
  }

  return departure;
}

async function impactAt(manager: EntityManager, id: string, now: Date) {
  const rows = await manager.query<
    { id: string; status: string; passengers: number; retainedVnd: number }[]
  >(
    `SELECT booking.id,booking.status,adult_count+child_count+infant_count AS passengers,balance.retained::float8 AS "retainedVnd"
FROM bookings booking ${bookingReceiptBalance} ${bookingRefundBalance}
WHERE booking.departure_id=$1 AND (booking.status='confirmed' OR (booking.status='pending' AND booking.hold_expires_at>$2))
ORDER BY booking.id`,
    [id, now],
  );
  const pending = rows.filter((row) => row.status === 'pending').length;

  return {
    rows,
    pending,
    confirmed: rows.length - pending,
    passengers: rows.reduce((total, row) => total + row.passengers, 0),
    retainedVnd: rows.reduce((total, row) => total + row.retainedVnd, 0),
    impactRevision: createHash('sha256')
      .update(JSON.stringify([id, rows]))
      .digest('hex'),
  };
}

export async function previewCancellation(
  manager: EntityManager,
  id: string,
  now: Date,
) {
  await eligibleDeparture(manager, id, false);

  const { pending, confirmed, passengers, retainedVnd, impactRevision } =
    await impactAt(manager, id, now);

  return { pending, confirmed, passengers, retainedVnd, impactRevision };
}

export async function cancelDeparture(
  manager: EntityManager,
  sagas: BookingSagaOptions,
  request: CancelDepartureRequest,
  clock: BookingClock,
  processId = getProcessId(),
) {
  const { id, actorUserId, reason } = request;
  const explanation = request.explanation?.trim();
  const internalNote = request.internalNote?.trim() || undefined;

  if (
    !actorUserId?.trim() ||
    actorUserId.length > 128 ||
    !DEPARTURE_CANCELLATION_REASONS.some((value) => value === reason) ||
    !explanation ||
    explanation.length > 1000 ||
    explanation.includes('\0') ||
    (internalNote &&
      (internalNote.length > 1000 || internalNote.includes('\0'))) ||
    !/^[a-f0-9]{64}$/.test(request.impactRevision)
  ) {
    throw new BadRequestException('Invalid cancellation');
  }

  const departure = await eligibleDeparture(manager, id, true);
  await manager.query(
    `SELECT id FROM bookings WHERE (departure_id=$1 AND status IN ('confirmed','pending'))
      OR id IN (SELECT booking_id FROM booking_customer_requests WHERE proposed_departure_id=$1 AND status='pending')
      ORDER BY id FOR UPDATE`,
    [id],
  );

  const occurredAt = clock.now();
  const { rows, impactRevision, ...impact } = await impactAt(
    manager,
    id,
    occurredAt,
  );

  if (impactRevision !== request.impactRevision) {
    throw new ConflictException('DEPARTURE_IMPACT_CHANGED');
  }

  await notifyDepartureAssignment(
    manager,
    id,
    departure.code,
    occurredAt,
    actorUserId,
    'COMPLETE',
    processId,
  );
  await manager.query(
    "UPDATE departures SET status='closed',operation_status='cancelled',operation_revision=operation_revision+1 WHERE id=$1",
    [id],
  );
  const incoming = await manager.query<
    { bookingId: string; requestId: string }[]
  >(
    `SELECT booking_id AS "bookingId",id AS "requestId" FROM booking_customer_requests
      WHERE proposed_departure_id=$1 AND status='pending'`,
    [id],
  );

  for (const { bookingId, requestId } of incoming) {
    const booking = await getBooking(manager, bookingId, 'vi');

    await rejectBookingCustomerRequest(
      manager,
      booking,
      'departure_change',
      {
        id: bookingId,
        actorUserId,
        requestId,
        decision: 'rejected',
        reason: explanation,
        locale: 'vi',
      },
      occurredAt,
      { processId },
    );
  }

  await manager.query(
    `UPDATE booking_customer_requests SET preserved=true
    WHERE status='pending' AND type='departure_change' AND booking_id IN (SELECT id FROM bookings WHERE departure_id=$1)`,
    [id],
  );

  const children = [];

  for (const row of rows) {
    const booking = await getBooking(manager, row.id, 'vi');

    children.push({
      key: booking.id,
      references: [booking.code, departure.code],
      input: { departureId: id, bookingId: booking.id, processId },
    });

    const pending =
      booking.customerRequest?.status === 'pending'
        ? booking.customerRequest
        : undefined;
    const outcome =
      pending?.type === 'cancellation'
        ? 'cancellation_approved'
        : pending?.type === 'departure_change'
          ? 'change_requested'
          : booking.status === 'pending' &&
              booking.paidVnd === 0 &&
              booking.totalVnd > 0
            ? 'hold_cancelled'
            : 'awaiting_choice';

    const [entry] = await manager.query<
      { operatorId: string | null; progress: string }[]
    >(
      `INSERT INTO departure_cancellation_bookings (departure_id,booking_id,occurred_at,retained_vnd,request_id,outcome,operator_id,operator_name,progress)
      SELECT $1,$2,$3,$4,$5,$6,operator_id,operator_name,
      CASE WHEN $6='hold_cancelled' THEN 'resolved'
      WHEN $6='cancellation_approved' THEN CASE WHEN $4::bigint>0 THEN 'awaiting_refund' ELSE 'resolved' END
      WHEN $6='change_requested' THEN 'change_requested' ELSE 'awaiting_contact' END
      FROM departures WHERE id=$1 RETURNING operator_id AS "operatorId",progress`,
      [id, booking.id, occurredAt, row.retainedVnd, pending?.id, outcome],
    );

    if (entry.progress !== 'resolved') {
      await enqueueNotification(
        manager,
        {
          type: entry.operatorId
            ? 'CANCELLATION_CASE_ASSIGNED'
            : 'CANCELLATION_CASE_OPENED',
          priority: 'ATTENTION',
          occurredAt: occurredAt.toISOString(),
          occurrenceId: randomUUID(),
          actorUserId,
          assigneeUserId: entry.operatorId ?? undefined,
          target: { kind: 'CANCELLATION_CASE', id },
          data: { bookingCode: booking.code, bookingId: booking.id },
          work: {
            key: 'case:' + id + ':' + booking.id,
            version: await nextNotificationVersion(manager),
            action: 'ASSIGN',
          },
        },
        processId,
      );
    }

    if (pending?.type === 'departure_change') {
      await notifyBookingRequest(
        manager,
        booking,
        { ...pending, status: 'approved', preserved: false },
        occurredAt,
        actorUserId,
        processId,
      );
    }

    if (pending?.type === 'cancellation') {
      await finishBookingCustomerRequest(
        manager,
        pending.id,
        'approved',
        occurredAt,
        { booking, actorUserId, processId },
        explanation,
      );
    }

    if (outcome === 'hold_cancelled' || outcome === 'cancellation_approved') {
      await saveCancellation(
        manager,
        sagas.service,
        booking,
        {
          id: booking.id,
          locale: 'vi',
          reason: 'departure_cancelled',
          note: explanation,
        },
        { type: 'staff', userId: actorUserId },
        occurredAt,
        processId,
        true,
      );
    }
  }

  await manager.query(
    `UPDATE booking_collections SET cancelled_departure_id=$1
     WHERE booking_id=ANY($2::uuid[]) AND cancelled_departure_id IS NULL`,
    [id, rows.map((row) => row.id)],
  );

  await sagas.service.startGroup(
    sagas.cancellation,
    { departureId: id, bookingCount: rows.length },
    {
      transaction: manager,
      idempotency: { subject: actorUserId, key: id },
      groupKey: id,
      childDefinition: sagas.cancellationBooking,
      references: [departure.code],
      children,
    },
  );

  await cancelObsoleteMeetingNotices(
    manager,
    id,
    null,
    actorUserId,
    occurredAt,
    processId,
  );
  await appendDepartureOperationHistory(manager, {
    departureId: id,
    occurredAt,
    actorUserId,
    action: 'departure_cancelled',
    details: { reason, explanation, internalNote, ...impact },
  });
  await recordBookingAudit(
    manager,
    staffBookingAudit(actorUserId, occurredAt, processId),
    'departure.cancel',
    { id, code: departure.code },
    [
      {
        name: 'operationStatus',
        before: departure.operationStatus,
        after: 'cancelled',
      },
      { name: 'status', before: departure.status, after: 'closed' },
    ],
  );
}

export type CancellationBooking = {
  departureId: string;
  bookingId: string;
  processId: string;
};

export async function queueCancellationNotices(
  manager: EntityManager,
  { departureId: id, bookingId, processId }: CancellationBooking,
) {
  const [departure] = await manager.query<
    {
      outcome: string;
      occurredAt: Date;
      actorUserId: string;
      explanation: string;
      code: string;
    }[]
  >(
    `SELECT c.outcome, c.occurred_at AS "occurredAt", h.actor_user_id AS "actorUserId",
       h.details->>'explanation' AS explanation, ${departureCode} AS code
     FROM departure_cancellation_bookings c
     JOIN departures departure ON departure.id=c.departure_id
     JOIN departure_operation_history h ON h.departure_id=c.departure_id AND h.action='departure_cancelled'
     WHERE c.departure_id=$1 AND c.booking_id=$2 FOR UPDATE OF c`,
    [id, bookingId],
  );
  const [notice] = await manager.query<{ id: string }[]>(
    `SELECT id FROM departure_notifications
     WHERE departure_id=$1 AND booking_id=$2 AND kind='departure_cancelled'`,
    [id, bookingId],
  );

  const collections = await manager.query<{ id: string }[]>(
    `SELECT id FROM booking_collections
     WHERE booking_id=$1 AND cancelled_departure_id=$2 ORDER BY id`,
    [bookingId, id],
  );
  const collectionIds = collections.map((collection) => collection.id);

  if (notice) {
    return collectionIds;
  }

  const { occurredAt, actorUserId, explanation, outcome } = departure;
  const booking = await getBooking(manager, bookingId, 'vi');

  await notifyBookingOwner(manager, booking, {
    type: 'DEPARTURE_CANCELLED',
    priority: 'URGENT',
    occurredAt,
    occurrenceId: booking.id + ':' + id,
    targetKind: 'CUSTOMER_DEPARTURE_CANCELLATION',
    data: { departureId: id, departureCode: departure.code, outcome },
    actorUserId,
    processId,
  });

  await enqueueDepartureNotice(
    manager,
    {
      departureId: id,
      departureCode: departure.code,
      bookingId: booking.id,
      bookingCode: booking.code,
      kind: 'departure_cancelled',
      meetingRevision: 0,
      note: explanation,
      recipient: '',
      subject: '',
      text: '',
      fingerprint: '',
      actorUserId,
      processId,
    },
    occurredAt,
  );

  return collectionIds;
}
