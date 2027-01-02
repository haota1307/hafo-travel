import { enqueueNotification } from '@common/notification-delivery/postgres';
import { bookingCode } from '@booking/reservation/repositories/booking-query';
import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import { BookingSagaOptions } from '@booking/reservation/sagas/booking-saga.providers';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  KafkaEvent,
  KafkaService,
  KafkaHealthService,
  adjustPayment,
  paymentAdjusted,
  type KafkaMessageContext,
} from '@common/kafka';
import {
  OutboxWorker,
  type OutboxEntry,
} from '@common/utils/outbox-worker.util';
import type {
  PaymentAdjustment,
  PaymentAdjustmentResult,
} from '@common/interfaces/kafka/payment-adjustment.dto';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';

type Entry = OutboxEntry & PaymentAdjustment;

@Injectable()
export class PaymentAdjustmentService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly worker: OutboxWorker<Entry, void>;

  private createWorker() {
    return new OutboxWorker<Entry, void>({
      name: 'payment-adjustments',
      logger: new Logger(PaymentAdjustmentService.name),
      claim: async (now, lease) => {
        const [entry] = await this.database.query<Entry[]>(
          `WITH candidate AS (
            SELECT id FROM payment_adjustment_outbox
            WHERE status <> 'synced' AND next_attempt_at <= $1
            ORDER BY next_attempt_at, sequence FOR UPDATE SKIP LOCKED LIMIT 1
          ), claimed AS (
            UPDATE payment_adjustment_outbox SET lease_token = $2, next_attempt_at = $3
            WHERE id IN (SELECT id FROM candidate) RETURNING *
          )
          SELECT id, id AS "commandId", booking_id AS "bookingId", sequence,
            request, process_id AS "processId", attempts
          FROM claimed`,
          [now, lease.leaseToken, lease.leaseExpiresAt],
        );

        return entry ? { ...entry, ...lease } : null;
      },
      deliver: async ({
        bookingId,
        sequence,
        commandId,
        request,
        processId,
        attempts,
      }) => {
        if (attempts >= this.config.syncAttempts) {
          return;
        }

        await this.updates.publish(bookingId);
        await this.kafka.sendCommand(
          adjustPayment,
          { bookingId, sequence, commandId, request, processId },
          { key: bookingId, messageId: commandId, processId },
        );
      },
      complete: (entry, _, now) =>
        this.schedule(entry, new Date(now.getTime() + 30000), 'pending'),
      classifyError: () => ({ code: 'publish_failed' }),
      fail: (entry, failure) => this.schedule(entry, failure.retryAt, 'failed'),
      maxAttempts: this.config.syncAttempts,
    });
  }

  constructor(
    private readonly config: BookingSagaConfiguration,
    private readonly database: DataSource,
    private readonly sagas: BookingSagaOptions,
    private readonly kafka: KafkaService,
    private readonly health: KafkaHealthService,
    private readonly updates: BookingPaymentUpdatesService,
  ) {
    this.worker = this.createWorker();
  }

  private async schedule(entry: Entry, retryAt: Date | null, status: string) {
    const exhausted =
      entry.attempts >= this.config.syncAttempts ||
      (status === 'failed' && retryAt === null);

    return this.database.transaction(async (manager) => {
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE payment_adjustment_outbox SET attempts = least(attempts + 1, $5),
          next_attempt_at = $3, status = $4, lease_token = NULL
         WHERE id = $1 AND lease_token = $2 AND status <> 'synced'`,
        [
          entry.id,
          entry.leaseToken,
          exhausted ? null : retryAt,
          exhausted ? 'requires_intervention' : status,
          this.config.syncAttempts,
        ],
      );

      if (count && exhausted) {
        const [{ code, key }] = await manager.query<
          { code: string; key: string | null }[]
        >(
          `SELECT ${bookingCode} AS code, command_key AS key
           FROM bookings booking
           JOIN payment_adjustment_outbox adjustment ON adjustment.booking_id = booking.id
           WHERE adjustment.id = $1`,
          [entry.id],
        );
        const [runId, step] = key?.split(':') ?? [];
        await enqueueNotification(
          manager,
          runId
            ? {
                type: 'SAGA_INTERVENTION_REQUIRED',
                priority: 'ATTENTION',
                occurredAt: new Date().toISOString(),
                occurrenceId: runId + ':' + entry.sequence,
                target: { kind: 'SAGA', id: runId },
                data: { step, action: 'retry' },
              }
            : {
                type: 'PAYMENT_ADJUSTMENT_REQUIRED',
                priority: 'ATTENTION',
                occurredAt: new Date().toISOString(),
                occurrenceId: entry.id,
                target: { kind: 'BOOKING_ADJUSTMENT', id: entry.bookingId },
                data: { bookingCode: code },
              },
        );
      }

      return count > 0;
    });
  }

  @KafkaEvent(paymentAdjusted)
  async receive(result: PaymentAdjustmentResult, context: KafkaMessageContext) {
    const { bookingId, commandId, sequence, processId } = result;

    if (
      context.metadata.source !== 'payment' ||
      bookingId !== context.key ||
      context.metadata.correlationId !== commandId
    ) {
      return;
    }

    const [entry] = await this.database.query<
      { key: string | null; token: string; result: unknown }[]
    >(
      `SELECT command_key AS key,signal_token AS token,step_result AS result
       FROM payment_adjustment_outbox
       WHERE booking_id=$1 AND id=$2 AND sequence=$3 AND process_id=$4 AND status<>'synced'`,
      [bookingId, commandId, sequence, processId],
    );

    if (!entry) {
      return;
    }

    const [runId, step, phase] = entry.key?.split(':') ?? [];

    if (runId) {
      const accepted = await this.sagas.service.signal({
        runId,
        step,
        direction: phase === 'compensate' ? 'compensate' : 'execute',
        signalId: commandId,
        signalToken: entry.token,
        status: 'succeeded',
        result: entry.result ?? undefined,
      });

      if (!accepted) {
        const run = await this.sagas.service.inspect(runId);

        if (
          !run?.steps.some(
            (item) =>
              item.name === step &&
              (phase === 'compensate'
                ? item.compensation?.signalId
                : item.signalId) === commandId,
          )
        ) {
          return;
        }
      }
    }

    await this.database.transaction(async (manager) => {
      await manager.query(
        "UPDATE payment_adjustment_outbox SET status='synced',next_attempt_at=NULL,lease_token=NULL,signal_token=NULL WHERE id=$1",
        [commandId],
      );

      if (step === 'syncBookingLimits') {
        await manager.query(
          'UPDATE bookings SET departure_change_run_id=NULL WHERE id=$1 AND departure_change_run_id=$2',
          [bookingId, runId],
        );
      }
    });
    await this.updates.publish(bookingId);
  }

  onApplicationBootstrap() {
    if (this.health.check().producer !== 'disabled') {
      this.worker.start();
    }
  }

  onModuleDestroy() {
    return this.worker.stop();
  }
}
