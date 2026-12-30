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
        execute: async ({ input, runId }) => {
          const receipt = await this.payments.getRefund(input.refundId, runId);

          if (
            !receipt ||
            receipt.bookingId !== input.bookingId ||
            receipt.refundId !== input.refundId
          ) {
            throw new SagaRejectedError();
          }

          await this.sync(receipt, runId);

          return { refundId: receipt.refundId, code: receipt.code };
        },
      },
    ];
  }

  sync(receipt: Refund, processId: string, historyOnly?: true) {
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

    return this.database.transaction((manager) =>
      consumeBookingRefundChange(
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
      ),
    );
  }
}
