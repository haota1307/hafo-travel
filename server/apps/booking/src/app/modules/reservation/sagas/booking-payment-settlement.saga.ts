import type { PaymentSucceededDto } from '@common/interfaces/kafka/payment-events.dto';
import {
  type SagaDefinition,
  type SagaOrchestrationService,
  SagaRejectedError,
  WAIT_FOR_SIGNAL,
} from '@common/saga-orchestration';

import type { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import type { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';
import type { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import type { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';

type SettlementInput = {
  event: PaymentSucceededDto;
  messageId: string;
  processId: string;
};

type SettlementDecision = {
  status: string;
  duringCustomerRequest?: boolean;
};

export class BookingPaymentSettlementSaga implements SagaDefinition<
  SettlementInput,
  SettlementDecision
> {
  readonly name = 'BookingPaymentSettlementSaga';
  readonly version = 1;
  readonly steps: SagaDefinition<SettlementInput, SettlementDecision>['steps'];

  constructor(
    private readonly payments: BookingPaymentService,
    private readonly receipts: BookingReceiptRepository,
    private readonly updates: BookingPaymentUpdatesService,
    private readonly sagas: SagaOrchestrationService,
    configuration: BookingSagaConfiguration,
  ) {
    this.steps = [
      {
        name: 'settleTransfer',
        timeoutMs: 60 * 60_000,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        execute: async ({ input }) => {
          const { event, processId } = input;
          const state = await this.payments.verifyTransfer(event, processId);

          if (state !== 'matched' && state !== 'confirmed') {
            return { status: 'conflict' };
          }

          const result = await this.receipts.record(
            event,
            input,
            this.sagas,
            state === 'confirmed',
          );

          if (result?.status === 'duplicate' || result?.status === 'rejected') {
            const runId = await this.receipts.checkout(event.referenceId);
            const checkout = runId && (await this.sagas.inspect(runId));

            if (
              checkout &&
              checkout.steps.some(
                ({ name, status }) =>
                  name === 'awaitConfirmation' && status === 'succeeded',
              )
            ) {
              await this.sagas.signal({
                runId: checkout.id,
                step: 'awaitConfirmation',
                signalId: input.messageId,
                status: 'succeeded',
                result: { status: 'confirmed', closePayments: false },
              });
            }
          }

          await this.updates.publish(event.referenceId);

          return result ?? { status: 'received' };
        },
        compensate: {
          timeoutMs: 60 * 60_000,
          retry: {
            safe: true,
            manual: true,
            maxAttempts: configuration.compensationAttempts,
          },
          onUnknown: {
            verify: async ({ input }) => {
              const { event, processId } = input;

              if (
                (await this.payments.verifyTransfer(event, processId)) !==
                'rejected'
              ) {
                return { status: 'unknown' };
              }

              await this.receipts.review(event);
              await this.updates.publish(event.referenceId);

              return { status: 'succeeded', result: undefined };
            },
          },
          execute: async ({ input, result, commandKey, signalToken }) => {
            if (result.status !== 'rejected') {
              throw new SagaRejectedError();
            }

            const synced = await this.payments.rejectTransfer(
              input.event,
              input.processId,
              !!result.duringCustomerRequest,
              { commandKey, signalToken },
            );

            if (!synced) {
              return WAIT_FOR_SIGNAL;
            }

            await this.receipts.review(input.event);
            await this.updates.publish(input.event.referenceId);
          },
        },
      },
      {
        name: 'confirmSettlement',
        timeoutMs: 60 * 60_000,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        execute: async ({ results }) => {
          const decision = results['settleTransfer'] as SettlementDecision;

          if (decision.status === 'rejected') {
            throw new SagaRejectedError();
          }

          return decision;
        },
      },
    ];
  }
}
