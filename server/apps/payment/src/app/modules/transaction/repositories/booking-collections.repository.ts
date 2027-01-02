import { BadRequestException, ConflictException } from '@nestjs/common';
import { In, IsNull, Not, type DataSource, type EntityManager } from 'typeorm';

import type { ReviseBookingCollectionsRequest } from '@common/interfaces/grpc/payment/v1/payment';
import { PaymentEntity } from '@common/entities/payment.entity';

import { bookingRefundTotal } from '@payment/refund/repositories/refund.repository';
import type { PaymentEvents } from '@payment/transaction/payment-events';
import { cancelPayment } from '@payment/transaction/repositories/payment-cancellation.repository';
import {
  closeCollection,
  expireIfDue,
  isBookingAmountCompatible,
  lockBookingCollections,
} from '@payment/transaction/repositories/transaction.repository';

export function reviseBookingCollections(
  database: DataSource | EntityManager,
  events: PaymentEvents,
  {
    referenceId,
    holdExpiresAt,
    totalVnd,
    cancelled,
    unpaidOnly,
    closeRequests,
    cancelledDepartureId,
    cancelledCollections,
    departureChange,
  }: ReviseBookingCollectionsRequest,
  processId: string,
) {
  const collectionIds =
    cancelledCollections?.collectionIds ?? departureChange?.collectionIds;

  if (
    !referenceId ||
    (departureChange &&
      (!departureChange.id ||
        !collectionIds?.length ||
        cancelled ||
        closeRequests ||
        totalVnd === undefined)) ||
    (cancelledCollections &&
      (!cancelled || !cancelledDepartureId || !collectionIds?.length)) ||
    (unpaidOnly && !cancelled) ||
    (!cancelled &&
      !closeRequests &&
      holdExpiresAt === undefined &&
      totalVnd === undefined) ||
    (holdExpiresAt !== undefined &&
      !Number.isFinite(Date.parse(holdExpiresAt))) ||
    (totalVnd !== undefined &&
      (!Number.isSafeInteger(totalVnd) || totalVnd < 0))
  ) {
    throw new BadRequestException('Invalid booking limits');
  }

  return database.transaction(async (transaction) => {
    if (cancelled || departureChange) {
      await transaction.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 4))',
        [referenceId],
      );
    }

    if (departureChange) {
      const applied = await transaction.query<{ change_id: string }[]>(
        'INSERT INTO booking_departure_changes (reference_id, change_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING change_id',
        [referenceId, departureChange.id],
      );

      if (!applied.length) {
        return {};
      }
    }

    if (cancelled && !cancelledDepartureId) {
      const closed = await transaction.query<{ reference_id: string }[]>(
        'INSERT INTO closed_bookings (reference_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING reference_id',
        [referenceId],
      );

      if (!closed.length) {
        return {};
      }
    }

    if (cancelledDepartureId && collectionIds) {
      const inserted = await transaction.query<{ collection_id: string }[]>(
        `INSERT INTO closed_booking_collections (reference_id, collection_id, departure_id)
         SELECT $1, id, $2 FROM unnest($3::text[]) AS selected(id)
         ON CONFLICT DO NOTHING RETURNING collection_id`,
        [referenceId, cancelledDepartureId, collectionIds],
      );

      if (inserted.length !== collectionIds.length) {
        const existing = await transaction.query<{ collection_id: string }[]>(
          `SELECT collection_id FROM closed_booking_collections
           WHERE reference_id=$1 AND departure_id=$2 AND collection_id=ANY($3::text[])`,
          [referenceId, cancelledDepartureId, collectionIds],
        );

        if (inserted.length || existing.length !== collectionIds.length) {
          throw new ConflictException('BOOKING_COLLECTIONS_CHANGED');
        }

        return {};
      }
    }

    const open = await lockBookingCollections(
      transaction,
      referenceId,
      collectionIds,
    );

    if (cancelled && cancelledDepartureId) {
      await transaction.update(
        PaymentEntity,
        {
          referenceId,
          method: 'transfer',
          cancelledDepartureId: IsNull(),
          ...(collectionIds ? { collectionId: In(collectionIds) } : {}),
        },
        { cancelledDepartureId },
      );
    }

    if (
      unpaidOnly &&
      (await transaction.existsBy(PaymentEntity, {
        referenceId,
        bookingCode: Not(IsNull()),
        status: 'SUCCEEDED',
      }))
    ) {
      throw new ConflictException('BOOKING_BALANCE_CHANGED');
    }

    const cutoff = holdExpiresAt ? new Date(holdExpiresAt) : undefined;
    const pending: PaymentEntity[] = [];
    const inactive: PaymentEntity[] = [];

    for (const item of open) {
      if (cancelled || closeRequests) {
        const closed = await cancelPayment(
          transaction,
          events,
          item,
          cancelled ? 'BOOKING_CANCELLED' : 'CALLER_REQUEST',
          processId,
        );

        if (closed.openRequest) {
          await closeCollection(transaction, item.collectionId);
        }

        continue;
      }

      const current = await expireIfDue(transaction, item, events, processId);

      if (current.status !== 'PENDING') {
        inactive.push(current);
      } else if (cutoff && current.expiresAt && current.expiresAt > cutoff) {
        await cancelPayment(
          transaction,
          events,
          current,
          'HOLD_SHORTENED',
          processId,
        );
        inactive.push(current);
      } else {
        pending.push(current);
      }
    }

    if (totalVnd === undefined || !open.length) {
      return {};
    }

    const [{ retained }] = await transaction.query<{ retained: number }[]>(
      `SELECT (COALESCE(sum(amount), 0) - ${bookingRefundTotal})::float8 AS retained
       FROM payments WHERE reference_id = $1 AND booking_code IS NOT NULL AND status = 'SUCCEEDED'`,
      [referenceId],
    );
    const limit = Math.max(0, totalVnd - retained);
    let reserved = pending.reduce((sum, item) => sum + item.amount, 0);

    for (const item of pending) {
      if (
        reserved <= limit &&
        isBookingAmountCompatible(item, totalVnd, retained)
      ) {
        continue;
      }

      const cancelled = await cancelPayment(
        transaction,
        events,
        item,
        item.paymentType === 'full' && item.amount < limit
          ? 'BOOKING_TOTAL_INCREASED'
          : 'BOOKING_TOTAL_REDUCED',
        processId,
      );

      if (cancelled.openRequest) {
        await closeCollection(transaction, item.collectionId);
      }

      reserved -= item.amount;
    }

    for (const item of inactive.reverse()) {
      if (
        reserved + item.amount > limit ||
        !isBookingAmountCompatible(item, totalVnd, retained)
      ) {
        await closeCollection(transaction, item.collectionId);
      } else {
        reserved += item.amount;
      }
    }

    return {};
  });
}
