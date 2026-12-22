import { BadRequestException, ConflictException } from '@nestjs/common';
import { IsNull, Not, type DataSource } from 'typeorm';

import type { ReviseBookingCollectionsRequest } from '@common/interfaces/grpc/payment/v1/payment';
import { PaymentEntity } from '@common/entities/payment.entity';

import type { PaymentEvents } from '@payment/transaction/payment-events';
import { cancelPayment } from '@payment/transaction/repositories/payment-cancellation.repository';
import {
  closeCollection,
  expireIfDue,
  isBookingAmountCompatible,
  lockBookingCollections,
} from '@payment/transaction/repositories/transaction.repository';

export function reviseBookingCollections(
  database: DataSource,
  events: PaymentEvents,
  {
    referenceId,
    holdExpiresAt,
    totalVnd,
    cancelled,
    unpaidOnly,
    closeRequests,
  }: ReviseBookingCollectionsRequest,
  processId: string,
) {
  if (
    !referenceId ||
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
    const open = await lockBookingCollections(transaction, referenceId);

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

    const paid = await transaction.sum(PaymentEntity, 'amount', {
      referenceId,
      bookingCode: Not(IsNull()),
      status: 'SUCCEEDED',
    });
    const limit = Math.max(0, totalVnd - (paid ?? 0));
    let reserved = pending.reduce((sum, item) => sum + item.amount, 0);

    for (const item of pending) {
      if (
        reserved <= limit &&
        isBookingAmountCompatible(item, totalVnd, paid ?? 0)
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
        !isBookingAmountCompatible(item, totalVnd, paid ?? 0)
      ) {
        await closeCollection(transaction, item.collectionId);
      } else {
        reserved += item.amount;
      }
    }

    return {};
  });
}
