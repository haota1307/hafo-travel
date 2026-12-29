import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import { notifyDepartureAssignment } from '@booking/departure-operations/repositories/departure-operator.repository';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import { getProcessId } from '@common/utils/string.util';
import type { CompleteDepartureRequest } from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
} from '@booking/common/booking-audit';
import type { BookingClock } from '@booking/common/booking-clock';
import { appendDepartureOperationHistory } from '@booking/departure-operations/repositories/departure-operation-history.repository';
import { enqueueDepartureNotice } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import {
  handoverTasks,
  listDepartureTasks,
} from '@booking/departure-operations/repositories/departure-task.repository';
import { departureCode } from '@booking/departure/repositories/departure.expression';

export const expectedReturnDate = `(SELECT departure.departure_date + (published_page->>'durationDays')::int - 1
FROM tour_locales WHERE tour_id=departure.tour_id AND published_page->>'durationDays' ~ '^[1-9][0-9]{0,3}$'
ORDER BY locale='vi' DESC,locale LIMIT 1)`;

export const previouslyCompleted = `EXISTS (SELECT 1 FROM departure_operation_history
WHERE departure_id=departure.id AND action='departure_completed')`;

export async function completeDeparture(
  manager: EntityManager,
  request: CompleteDepartureRequest,
  clock: BookingClock,
  processId = getProcessId(),
) {
  const { id, actorUserId, outcome } = request;
  const actual = new Date(request.actualReturnAt);
  const dateReason = request.dateReason?.trim();
  const description = request.description?.trim();

  if (
    !actorUserId?.trim() ||
    actorUserId.length > 128 ||
    !Number.isFinite(actual.getTime()) ||
    !['planned', 'changed', 'incident'].includes(outcome) ||
    [dateReason, description, request.exceptions, request.notes].some(
      (value) => value && (value.length > 1000 || value.includes('\0')),
    )
  ) {
    throw new BadRequestException('Invalid trip completion');
  }

  const [departure] = await manager.query<
    {
      code: string;
      status: string;
      beforeStart: boolean;
      differentDay: boolean;
    }[]
  >(
    `SELECT ${departureCode} AS code,operation_status AS status,
 ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < departure_date AS "beforeStart",
 ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <> ${expectedReturnDate} AS "differentDay"
 FROM departures departure WHERE id=$1 AND deleted_at IS NULL FOR UPDATE`,
    [id, actual],
  );

  if (!departure) {
    throw new NotFoundException('Departure not found');
  }

  const occurredAt = clock.now();

  if (
    departure.status !== 'departed' ||
    !request.returned ||
    actual > occurredAt ||
    departure.beforeStart
  ) {
    throw new ConflictException('DEPARTURE_NOT_RETURNED');
  }
  if (
    !request.passengersAccountedFor ||
    !request.safetyControlled ||
    !request.emergenciesReceived
  ) {
    throw new ConflictException('DEPARTURE_SAFETY_UNRESOLVED');
  }
  if (
    (departure.differentDay && !dateReason) ||
    (outcome !== 'planned' && !description)
  ) {
    throw new BadRequestException('DEPARTURE_EXPLANATION_REQUIRED');
  }

  if (!request.collectionsRecorded || !request.cashReceipted) {
    throw new ConflictException('DEPARTURE_COLLECTIONS_UNRECORDED');
  }

  const shortageExplanation = request.shortageExplanation?.trim();
  const shortageResolution = request.shortageResolution?.trim();

  if (
    request.hasShortage &&
    (!shortageExplanation || !shortageResolution || !request.shortageApproved)
  ) {
    throw new ConflictException('DEPARTURE_SHORTAGE_UNRESOLVED');
  }

  const [{ firstCompletion }] = await manager.query<
    { firstCompletion: boolean }[]
  >(
    `SELECT NOT ${previouslyCompleted} AS "firstCompletion" FROM departures departure WHERE id=$1`,
    [id],
  );

  const review = await listDepartureTasks(manager, id, occurredAt);

  if (request.completionRevision !== review.completionRevision) {
    throw new ConflictException('DEPARTURE_COMPLETION_CHANGED');
  }

  const tasks = (request.tasks ?? []).filter(
    (task) =>
      firstCompletion ||
      (['debt', 'refund', 'reconciliation', 'remittance'].includes(task.kind) &&
        !review.items.some(
          (existing) =>
            existing.kind === task.kind &&
            existing.bookingId === task.bookingId &&
            (existing.transactionId ?? undefined) === task.transactionId,
        )),
  );

  if (tasks.length) {
    await setNotificationProcessId(manager, processId);
    await handoverTasks(manager, id, tasks, actorUserId, occurredAt);
  }

  const finalReview = tasks.length
    ? await listDepartureTasks(manager, id, occurredAt)
    : review;

  if (finalReview.needsHandover) {
    throw new ConflictException('DEPARTURE_HANDOVER_REQUIRED');
  }

  await manager.query(
    `UPDATE departures SET operation_status='completed',status='closed',operation_revision=operation_revision+1 WHERE id=$1`,
    [id],
  );

  if (firstCompletion) {
    const attendees = await manager.query<
      { id: string; code: string; customerUserId: string | null }[]
    >(
      `SELECT booking.id,${bookingCode} AS code, eligible.customer_user_id AS "customerUserId"
      FROM bookings booking
      LEFT JOIN review_eligible_bookings eligible ON eligible.booking_id=booking.id
      WHERE booking.departure_id=$1 AND booking.status='confirmed' AND EXISTS (
        SELECT 1 FROM departure_attendance a WHERE a.departure_id=$1 AND a.booking_id=booking.id
          AND a.invalidated_at IS NULL AND a.status='present'
      ) ORDER BY booking.code_number, booking.id`,
      [id],
    );

    const invitedOwners = new Set<string>();

    for (const booking of attendees) {
      await enqueueDepartureNotice(
        manager,
        {
          departureId: id,
          departureCode: departure.code,
          bookingId: booking.id,
          bookingCode: booking.code,
          kind: 'thank_you',
          reviewInvited: Boolean(booking.customerUserId),
          meetingRevision: 0,
          note: '',
          recipient: '',
          subject: '',
          text: '',
          fingerprint: '',
          actorUserId,
          processId,
        },
        occurredAt,
      );

      const { customerUserId } = booking;

      if (customerUserId && !invitedOwners.has(customerUserId)) {
        await notifyBookingOwner(
          manager,
          { ...booking, customerUserId },
          {
            type: 'TOUR_REVIEW_INVITATION',
            occurredAt,
            actorUserId,
            processId,
          },
        );
        invitedOwners.add(customerUserId);
      }
    }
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
  await appendDepartureOperationHistory(manager, {
    departureId: id,
    actorUserId,
    occurredAt,
    action: 'departure_completed',
    details: {
      previous: 'departed',
      next: 'completed',
      outcome,
      actualReturnAt: actual.toISOString(),
      dateReason,
      description,
      exceptions: request.exceptions?.trim(),
      notes: request.notes?.trim(),
      collectionsRecorded: true,
      cashReceipted: true,
      hasShortage: request.hasShortage,
      shortageApproved: request.hasShortage,
      ...(request.hasShortage && { shortageExplanation, shortageResolution }),
      returned: true,
      passengersAccountedFor: true,
      safetyControlled: true,
      emergenciesReceived: true,
    },
  });
  await recordBookingAudit(
    manager,
    staffBookingAudit(actorUserId, occurredAt, processId),
    'departure.complete',
    { id, code: departure.code },
    [{ name: 'operationStatus', before: 'departed', after: 'completed' }],
  );
}
