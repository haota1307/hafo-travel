import { BadRequestException } from '@nestjs/common';

import { DEPARTURE_CANCELLATION_REASONS } from '@common/constants/departure-operation.constants';
import type {
  Booking,
  CancelDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

export function requireDepartureCancellation(request: CancelDepartureRequest) {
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

  return { id, actorUserId, reason, explanation, internalNote };
}

export function cancellationCaseForBooking(
  booking: Booking,
  retainedVnd: number,
) {
  const pending =
    booking.customerRequest?.status === 'pending'
      ? booking.customerRequest
      : undefined;

  if (pending?.type === 'cancellation') {
    return {
      pending,
      outcome: 'cancellation_approved',
      progress: retainedVnd > 0 ? 'awaiting_refund' : 'resolved',
    };
  }
  if (pending?.type === 'departure_change') {
    return {
      pending,
      outcome: 'change_requested',
      progress: 'change_requested',
    };
  }
  if (
    booking.status === 'pending' &&
    booking.paidVnd === 0 &&
    booking.totalVnd > 0
  ) {
    return { pending, outcome: 'hold_cancelled', progress: 'resolved' };
  }

  return { pending, outcome: 'awaiting_choice', progress: 'awaiting_contact' };
}
