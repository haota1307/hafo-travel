import type { DataSource } from 'typeorm';

import {
  WAIT_FOR_SIGNAL,
  type SagaDefinition,
} from '@common/saga-orchestration';

import type { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import type { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import {
  type CancellationBooking,
  queueCancellationNotices,
} from '@booking/departure-operations/repositories/departure-cancellation.repository';

type Cancellation = {
  departureId: string;
  bookingCount: number;
};

export class DepartureCancellationSaga implements SagaDefinition<Cancellation> {
  readonly name = 'DepartureCancellationSaga';
  readonly version = 1;
  readonly steps: SagaDefinition<Cancellation>['steps'] = [
    {
      name: 'completeCancellation',
      timeoutMs: 60 * 60_000,
      retry: { safe: true, manual: true },
      onUnknown: 'resend',
      execute: async ({ input }) => input,
    },
  ];
}

export class DepartureCancellationBookingSaga implements SagaDefinition<CancellationBooking> {
  readonly name = 'DepartureCancellationBookingSaga';
  readonly version = 1;
  readonly steps: SagaDefinition<CancellationBooking>['steps'];

  constructor(
    database: DataSource,
    configuration: BookingSagaConfiguration,
    payments: BookingPaymentService,
  ) {
    this.steps = [
      {
        name: 'queueCancellationNotices',
        timeoutMs: 60 * 60_000,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        execute: ({ input }) =>
          database.transaction((manager) =>
            queueCancellationNotices(manager, input),
          ),
      },
      {
        name: 'closeDepartureCollections',
        timeoutMs: 60 * 60_000,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        when: ({ results }) =>
          (results['queueCancellationNotices'] as string[]).length > 0,
        execute: async ({ input, results, commandKey, signalToken }) => {
          const synced = await payments.closeDepartureCollections(
            input,
            results['queueCancellationNotices'] as string[],
            { commandKey, signalToken },
          );

          if (!synced) {
            return WAIT_FOR_SIGNAL;
          }
        },
      },
    ];
  }
}
