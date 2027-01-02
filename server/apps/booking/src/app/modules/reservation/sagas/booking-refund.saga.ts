import { WAIT_FOR_SIGNAL } from '@common/saga-orchestration';
import type { AdjustmentStep } from '@booking/reservation/repositories/booking-payment.repository';
import type { DataSource } from 'typeorm';

import type { Refund } from '@common/interfaces/grpc/payment/v1/payment';
import {
  type SagaDefinition,
  SagaRejectedError,
} from '@common/saga-orchestration';

import type { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import { consumeBookingRefundChange } from '@booking/reservation/repositories/booking-refund.repository';
import type { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';

type RefundReference = Pick<Refund, 'bookingId' | 'refundId'>;

export class BookingRefundSaga implements SagaDefinition<RefundReference> {
  readonly name = 'BookingRefundSaga';
  readonly version = 1;
  readonly steps: SagaDefinition<RefundReference>['steps'];

  constructor(
    private readonly database: DataSource,
    private readonly payments: BookingPaymentService,
    configuration: BookingSagaConfiguration,
  ) {
    this.steps = [
      {
        name: 'syncRefund',
        timeoutMs: 60 * 60_000,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        execute: async ({ input, runId, commandKey, signalToken }) => {
          const receipt = await this.payments.getRefund(input.refundId, runId);

          if (
            !receipt ||
            receipt.bookingId !== input.bookingId ||
            receipt.refundId !== input.refundId
          ) {
            throw new SagaRejectedError();
          }

          const result = { refundId: receipt.refundId, code: receipt.code };
          const pending = await this.sync(receipt, runId, undefined, {
            commandKey,
            signalToken,
            result,
          });

          return pending ? WAIT_FOR_SIGNAL : result;
        },
      },
    ];
  }

  sync(
    receipt: Refund,
    processId: string,
    historyOnly?: true,
    step?: AdjustmentStep,
  ) {
    const {
      refundId,
      bookingId,
      amount,
      code,
      method,
      occurredAt,
      createdAt,
      createdBy,
      voidedAt,
      voidedBy,
    } = receipt;
    const voided = Boolean(voidedAt);
    const action = historyOnly ? 'history' : voided ? 'voided' : 'recorded';

    return this.database.transaction(async (manager) => {
      await consumeBookingRefundChange(
        manager,
        {
          refundId,
          bookingId,
          amount,
          code,
          method,
          occurredAt,
          voided,
          historyOnly,
          actorUserId: voided ? voidedBy : createdBy,
        },
        {
          messageId: `refund:${refundId}:${action}`,
          processId,
          timestamp: voidedAt ?? createdAt,
        },
        step,
      );

      if (!step) {
        return false;
      }

      const [, count] = await manager.query<[unknown[], number]>(
        "UPDATE payment_adjustment_outbox SET signal_token=$2 WHERE command_key=$1 AND status<>'synced'",
        [step.commandKey, step.signalToken],
      );

      return count > 0;
    });
  }
}
