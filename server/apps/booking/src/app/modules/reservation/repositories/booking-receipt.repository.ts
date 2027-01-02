import { setNotificationProcessId } from '@common/notification-delivery/postgres';
import { syncRefundWork } from '@booking/reservation/repositories/booking-notification';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { KafkaMessageMetadata } from '@common/interfaces/kafka/kafka-envelope.dto';
import type {
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import type { SagaOrchestrationService } from '@common/saga-orchestration';
import { KafkaRetryableError } from '@common/kafka';

import { BookingClock } from '@booking/common/booking-clock';
import { bookingPaidEmail } from '@booking/reservation/domain/booking-email';
import { isBookingExpired } from '@booking/reservation/domain/booking-policy';
import { checkoutRunId } from '@booking/reservation/repositories/booking-checkout';
import { confirmBooking } from '@booking/reservation/repositories/booking-confirmation';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import { wasCustomerRequestPending } from '@booking/reservation/repositories/booking-customer-request-query';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { capCancellationRefunds } from '@booking/reservation/repositories/booking-payment.repository';
import { departureCode } from '@booking/departure/repositories/departure.expression';
import {
  bookingCode,
  getBooking,
} from '@booking/reservation/repositories/booking-query';

@Injectable()
export class BookingReceiptRepository {
  constructor(
    private readonly database: DataSource,
    private readonly clock: BookingClock,
  ) {}

  async references(bookingId: string) {
    const [codes] = await this.database.query<
      { booking: string; departure: string }[]
    >(
      `SELECT ${bookingCode} AS booking, ${departureCode} AS departure
       FROM bookings booking JOIN departures departure ON departure.id=booking.departure_id WHERE booking.id=$1`,
      [bookingId],
    );

    return codes ? [codes.booking, codes.departure] : [];
  }

  checkout(bookingId: string) {
    return checkoutRunId(this.database.manager, bookingId);
  }

  async review(
    event:
      | Pick<
          PaymentReconciliationRequiredDto,
          'transactionId' | 'collectionId' | 'paymentId' | 'amount'
        >
      | PaymentReconciledDto,
    manager: EntityManager = this.database.manager,
  ) {
    if ('action' in event) {
      await manager.query(
        `INSERT INTO booking_reconciliation(transaction_id,resolved,confirmed_payment_id)
      VALUES($1,$2,$3) ON CONFLICT(transaction_id) DO UPDATE SET resolved=excluded.resolved,confirmed_payment_id=excluded.confirmed_payment_id`,
        [event.transactionId, event.action === 'RESOLVED', event.paymentId],
      );
    } else {
      await manager.query(
        `INSERT INTO booking_reconciliation(transaction_id,collection_id,payment_id,amount_vnd)
      VALUES($1,$2,$3,$4) ON CONFLICT(transaction_id) DO UPDATE SET collection_id=excluded.collection_id,payment_id=excluded.payment_id,amount_vnd=excluded.amount_vnd`,
        [
          event.transactionId,
          event.collectionId,
          event.paymentId,
          event.amount,
        ],
      );
    }

    const [collection] = await manager.query<{ booking_id: string }[]>(
      `SELECT collection.booking_id FROM booking_reconciliation review
       JOIN booking_collections collection ON collection.id = review.collection_id
       WHERE review.transaction_id = $1`,
      [event.transactionId],
    );

    return collection?.booking_id;
  }

  async record(
    event:
      PaymentSucceededDto | (PaymentCancelledV2Dto & { transactionId: string }),
    {
      messageId,
      processId,
    }: Pick<KafkaMessageMetadata, 'messageId' | 'processId'>,
    sagas: SagaOrchestrationService,
    manuallyConfirmed = false,
  ) {
    const {
      referenceId,
      collectionId,
      amount,
      paymentId,
      transactionId,
      statusVersion,
    } = event;

    return this.database.transaction(async (manager) => {
      const [message] = await manager.query<{ message_id: string }[]>(
        `INSERT INTO booking_receipt_messages (message_id) VALUES ($1)
          ON CONFLICT DO NOTHING RETURNING message_id`,
        [messageId],
      );

      if (!message) {
        const [rejected] = await manager.query<
          { duringCustomerRequest: boolean }[]
        >(
          `SELECT (rejected_transfer->>'duringCustomerRequest')::boolean AS "duringCustomerRequest"
           FROM booking_receipt_messages WHERE message_id = $1 AND rejected_transfer @> $2::jsonb`,
          [messageId, { paymentId, transactionId }],
        );

        return rejected
          ? {
              status: 'rejected',
              duringCustomerRequest: rejected.duringCustomerRequest,
            }
          : { status: 'duplicate' };
      }

      const [departure] = await manager.query<{ id: string }[]>(
        `SELECT departure.id FROM bookings booking
          JOIN departures departure ON departure.id = booking.departure_id
          WHERE booking.id = $1
          FOR UPDATE OF departure`,
        [referenceId],
      );

      if (!departure) {
        return { status: 'unmatched' };
      }

      await setNotificationProcessId(manager, processId);
      await manager.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [
        referenceId,
      ]);

      const [collection] = await manager.query<
        { paymentType: string; departureCancelled: boolean }[]
      >(
        `SELECT payment_type AS "paymentType", cancelled_departure_id IS NOT NULL AS "departureCancelled"
          FROM booking_collections
          WHERE id = $1 AND booking_id = $2 AND amount = $3`,
        [collectionId, referenceId, amount],
      );

      if (!collection) {
        throw new KafkaRetryableError('Booking collection is not available');
      }

      if (event.status === 'CANCELLED') {
        await manager.query(
          `WITH cancelled AS (
           INSERT INTO booking_receipts (collection_id, payment_id, transaction_id, status_version, voided)
           VALUES ($1, $2, $3, $4, true)
           ON CONFLICT (collection_id) DO UPDATE SET voided = true, status_version = excluded.status_version
           WHERE booking_receipts.payment_id = excluded.payment_id
             AND booking_receipts.transaction_id = excluded.transaction_id
             AND booking_receipts.status_version < excluded.status_version
           RETURNING transaction_id
          )
          UPDATE departure_tasks task
          SET status='completed', result='receipt_voided', amount_vnd=0, revision=task.revision+1,
              history=task.history || jsonb_build_object(
                'actorUserId','system','occurredAt',$5::text,'status','completed',
                'operatorName',task.operator_name,'operatorId',task.operator_id,'dueDate',task.due_date,
                'amountVnd',0,'result','receipt_voided'
              )
          FROM cancelled
          WHERE task.transaction_id=cancelled.transaction_id AND task.kind='remittance'
            AND task.booking_id=$6 AND task.status <> 'completed'`,
          [
            collectionId,
            paymentId,
            transactionId,
            statusVersion,
            this.clock.now().toISOString(),
            referenceId,
          ],
        );

        const updated = await getBooking(manager, referenceId, 'vi');

        await capCancellationRefunds(manager, updated);
        await syncRefundWork(
          manager,
          updated,
          this.clock.now(),
          processId,
          undefined,
          false,
        );

        return;
      }

      const current = await getBooking(manager, referenceId, 'vi');
      const now = this.clock.now();

      if (current.departureId !== departure.id) {
        throw new KafkaRetryableError(
          'Booking departure changed while applying payment',
        );
      }

      const inactive =
        collection.departureCancelled ||
        current.departureOperationStatus === 'cancelled' ||
        current.status === 'cancelled' ||
        isBookingExpired(current, now);
      const duringCustomerRequest =
        event.bookingTransfer &&
        !inactive &&
        (event.bookingTransferMatchedAt
          ? await wasCustomerRequestPending(
              manager,
              current.id,
              event.bookingTransferMatchedAt,
            )
          : current.customerRequest?.status === 'pending');

      const mismatched =
        !manuallyConfirmed &&
        (amount > current.remainingVnd ||
          (collection.paymentType === 'full' &&
            amount !== current.remainingVnd) ||
          (collection.paymentType === 'deposit' && amount >= current.totalVnd));

      if (
        event.bookingTransfer &&
        (inactive || duringCustomerRequest || mismatched)
      ) {
        const [received] = await manager.query<{ collection_id: string }[]>(
          `SELECT collection_id FROM booking_receipts
           WHERE collection_id = $1 AND payment_id = $2 AND transaction_id = $3 AND NOT voided`,
          [collectionId, paymentId, transactionId],
        );

        if (!received) {
          await manager.query(
            'UPDATE booking_receipt_messages SET rejected_transfer = $2 WHERE message_id = $1',
            [messageId, { paymentId, transactionId, duringCustomerRequest }],
          );
        }

        return {
          status: received ? 'duplicate' : 'rejected',
          duringCustomerRequest,
        };
      }

      const [receipt] = await manager.query<{ collection_id: string }[]>(
        `INSERT INTO booking_receipts (collection_id, payment_id, transaction_id, status_version,cash_holder_id)
         VALUES ($1, $2, $3, $4,$5) ON CONFLICT DO NOTHING RETURNING collection_id`,
        [
          collectionId,
          paymentId,
          transactionId,
          statusVersion,
          event.cashHolderId,
        ],
      );

      if (
        receipt &&
        (current.status === 'cancelled' || amount > current.remainingVnd)
      ) {
        await syncRefundWork(
          manager,
          await getBooking(manager, referenceId, 'vi'),
          now,
          processId,
        );
      }

      if (receipt && event.cancelledDepartureId) {
        const target = Math.max(
          0,
          current.paidVnd +
            amount -
            (current.status === 'cancelled' ? 0 : current.totalVnd),
        );

        await manager.query(
          `UPDATE departure_cancellation_bookings SET refund_target_vnd=$3,
          refund_confirmed_at=CASE WHEN progress='awaiting_refund' THEN refund_confirmed_at ELSE $4 END,
          progress=CASE WHEN $3::bigint>$5 THEN 'awaiting_refund' ELSE 'resolved' END
          WHERE booking_id=$1 AND departure_id=(
            SELECT departure_id FROM departure_cancellation_bookings
            WHERE booking_id=$1 ORDER BY occurred_at DESC, (departure_id=$2) DESC LIMIT 1
          ) AND progress IN ('resolved','awaiting_refund')`,
          [
            referenceId,
            current.departureId,
            target,
            now,
            current.refundedVnd ?? 0,
          ],
        );

        return;
      }

      if (!receipt || inactive) {
        return { status: receipt ? 'inactive' : 'duplicate' };
      }

      const isDeposit = collection.paymentType === 'deposit';
      const paidInFull =
        current.remainingVnd > 0 && amount >= current.remainingVnd;

      if (
        current.status === 'pending' &&
        (isDeposit || amount >= current.remainingVnd)
      ) {
        await confirmBooking(
          manager,
          sagas,
          current,
          { actor: { type: 'system' }, occurredAt: now, processId },
          'vi',
          '',
          { id: collectionId, amount, paidInFull },
        );
      } else if (paidInFull || isDeposit) {
        await notifyBookingOwner(manager, current, {
          type: paidInFull ? 'BOOKING_PAID' : 'BOOKING_DEPOSIT',
          occurredAt: now,
          occurrenceId: collectionId,
          data: { amountVnd: String(amount) },
          payment: true,
          processId,
        });
      }

      if (paidInFull || isDeposit) {
        await enqueueBookingEmail(
          manager,
          current,
          `payment:${collectionId}`,
          (locale) => bookingPaidEmail(current.code, paidInFull, locale),
          processId,
        );
      }

      return { status: 'received' };
    });
  }
}
