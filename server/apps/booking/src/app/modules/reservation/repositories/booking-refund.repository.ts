import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import {
  syncRefundWork,
  notifyBookingOwner,
} from '@booking/reservation/repositories/booking-notification';
import type { EntityManager } from 'typeorm';

import type { KafkaMessageMetadata } from '@common/interfaces/kafka/kafka-envelope.dto';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import type { RefundChangedDto } from '@common/interfaces/kafka/payment-events.dto';

import {
  bookingRefundCorrectionEmail,
  bookingRefundEmail,
  REFUND_RECORDED_EMAIL,
  REFUND_VOIDED_EMAIL,
} from '@booking/reservation/domain/booking-email';
import {
  applyBookingRefund,
  type AdjustmentStep,
  enqueuePaymentRevision,
} from '@booking/reservation/repositories/booking-payment.repository';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import {
  getBooking,
  bookingCode,
  joins,
} from '@booking/reservation/repositories/booking-query';

type RefundEmailBooking = Pick<
  Booking,
  'id' | 'code' | 'customerUserId' | 'tourTitle'
> & { customerLocale: string; refundedVnd: number };

export async function consumeBookingRefundChange(
  transaction: EntityManager,
  event: RefundChangedDto,
  {
    messageId,
    processId,
    timestamp,
  }: Pick<KafkaMessageMetadata, 'messageId' | 'processId' | 'timestamp'>,
  step?: AdjustmentStep,
) {
  const [message] = await transaction.query<{ message_id: string }[]>(
    'INSERT INTO booking_receipt_messages (message_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING message_id',
    [messageId],
  );

  if (!message) {
    return;
  }

  const { refundId, bookingId, amount, voided, method, occurredAt } = event;
  const [owner] = await transaction.query<
    (Pick<RefundEmailBooking, 'customerLocale' | 'customerUserId'> & {
      totalVnd: number;
      status: string;
    })[]
  >(
    `SELECT status, (data->>'totalVnd')::float8 AS "totalVnd", data->>'customerUserId' AS "customerUserId",
            data->>'customerLocale' AS "customerLocale"
     FROM bookings WHERE id = $1 FOR NO KEY UPDATE`,
    [bookingId],
  );

  await setNotificationProcessId(transaction, processId);
  await applyBookingRefund(transaction, event);

  if (owner && !event.historyOnly) {
    const updated = await getBooking(transaction, bookingId, 'vi');
    const now = new Date(timestamp);
    await syncRefundWork(
      transaction,
      updated,
      now,
      processId,
      event.actorUserId,
      voided,
    );

    if (updated.customerUserId) {
      const [notice] = await transaction.query<{ code: string }[]>(
        `WITH marked AS (
          UPDATE booking_refunds
          SET notified_user_id=$3,correction_notified=$4
          WHERE refund_id=$1 AND booking_id=$2 AND voided=$4 AND code IS NOT NULL
            AND (NOT $4 AND notified_user_id IS NULL OR $4 AND notified_user_id=$3 AND NOT correction_notified)
          RETURNING code
        ) SELECT code FROM marked`,
        [refundId, bookingId, updated.customerUserId, voided],
      );

      if (notice) {
        await notifyBookingOwner(transaction, updated, {
          type: voided ? 'REFUND_VOIDED' : 'REFUND_RECORDED',
          occurrenceId: refundId,
          occurredAt: now,
          actorUserId: event.actorUserId,
          data: {
            refundId,
            refundCode: notice.code,
            amountVnd: String(amount),
          },
          processId,
        });
      }
    }
  }

  if (!event.historyOnly && owner && owner.status !== 'cancelled') {
    await enqueuePaymentRevision(
      transaction,
      { referenceId: bookingId, totalVnd: owner.totalVnd },
      processId,
      step,
    );
  }

  if (
    event.historyOnly ||
    !owner?.customerUserId ||
    (!voided && (!method || !occurredAt))
  ) {
    return;
  }

  const recordedKey = `${REFUND_RECORDED_EMAIL}${refundId}`;
  const eventKey = voided ? `${REFUND_VOIDED_EMAIL}${refundId}` : recordedKey;
  const locale = owner.customerLocale === 'en' ? 'en' : 'vi';
  const [booking] = await transaction.query<RefundEmailBooking[]>(
    `SELECT booking.id, ${bookingCode} AS code,
            booking.data->>'customerLocale' AS "customerLocale",
            booking.data->>'customerUserId' AS "customerUserId",
            COALESCE(NULLIF(localized.published_page->>'title', ''), NULLIF(vi.published_page->>'title', ''), tour.slug) AS "tourTitle",
            (SELECT coalesce(sum(amount), 0)::float8 FROM booking_refunds
             WHERE booking_id = booking.id AND NOT voided) AS "refundedVnd"
     FROM bookings booking JOIN departures departure ON departure.id = booking.departure_id ${joins}
     JOIN booking_refunds refund ON refund.booking_id = booking.id AND refund.refund_id = $3
     WHERE booking.id = $2 AND refund.voided = $4
       AND (NOT $4 OR EXISTS (
         SELECT 1 FROM booking_email_outbox notice
         WHERE notice.booking_id = booking.id AND notice.event_key = $5
           AND notice.customer_user_id = booking.data->>'customerUserId'
           AND (notice.outcome IS NULL OR notice.outcome = 'sent')
       ))`,
    [locale, bookingId, refundId, voided, recordedKey],
  );

  if (!booking) {
    return;
  }

  if (voided) {
    await enqueueBookingEmail(
      transaction,
      booking,
      eventKey,
      (language) => bookingRefundCorrectionEmail(booking, amount, language),
      processId,
    );
  } else if (method && occurredAt) {
    await enqueueBookingEmail(
      transaction,
      booking,
      eventKey,
      (language) =>
        bookingRefundEmail(booking, { amount, method, occurredAt }, language),
      processId,
    );
  }
}
