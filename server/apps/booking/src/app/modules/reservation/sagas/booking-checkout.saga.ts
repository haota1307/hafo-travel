import { HttpException, Injectable } from '@nestjs/common';

import {
  type SagaDefinition,
  SagaRejectedError,
  WAIT_FOR_SIGNAL,
} from '@common/saga-orchestration';

import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import type { CheckoutResult } from '@booking/reservation/repositories/booking-checkout';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';

type CheckoutInput = {
  bookingId: string;
  paymentChoice?: string;
  holdExpiresAt: string;
  processId?: string;
};

@Injectable()
export class BookingCheckoutSaga implements SagaDefinition<CheckoutInput> {
  readonly name = 'BookingCheckoutSaga';
  readonly version = 1;
  readonly steps: SagaDefinition<CheckoutInput>['steps'];

  constructor(
    payments: BookingPaymentService,
    configuration: BookingSagaConfiguration,
  ) {
    this.steps = [
      {
        name: 'createPayment',
        references: (result) => (typeof result === 'string' ? [result] : []),
        timeoutMs: 31 * 60_000,
        when: ({ input }) => !!input.paymentChoice,
        retry: { safe: true, maxAttempts: Number.MAX_SAFE_INTEGER },
        onUnknown: {
          verify: async ({ input }) => {
            const paymentCode = await payments.verifyCheckout(input.bookingId, {
              processId: input.processId,
              retryOwned: true,
            });

            return paymentCode
              ? { status: 'succeeded', result: paymentCode }
              : { status: 'unknown' };
          },
        },
        execute: async ({ input }) => {
          if (!input.paymentChoice) {
            return;
          }

          try {
            return await payments.issueCheckout(
              input.bookingId,
              input.paymentChoice,
              {
                processId: input.processId,
                retryOwned: true,
              },
            );
          } catch (error) {
            if (
              error instanceof HttpException &&
              [400, 404, 409].includes(error.getStatus())
            ) {
              throw new SagaRejectedError();
            }

            throw error;
          }
        },
      },
      {
        name: 'awaitConfirmation',
        supersedes: ['createPayment'],
        timeoutMs: 24 * 60 * 60_000,
        onUnknown: 'reconcile',
        execute: async () => WAIT_FOR_SIGNAL,
      },
      {
        name: 'closePayments',
        timeoutMs: 60 * 60_000,
        when: ({ results }) =>
          !!(results['awaitConfirmation'] as CheckoutResult).closePayments,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        execute: async ({ input, results, commandKey, signalToken }) => {
          const decision = results['awaitConfirmation'] as CheckoutResult;

          const synced = await payments.closeCheckout(
            input.bookingId,
            { commandKey, signalToken, result: decision },
            decision.processId,
          );

          if (!synced) {
            return WAIT_FOR_SIGNAL;
          }

          return decision;
        },
      },
    ];
  }
}
