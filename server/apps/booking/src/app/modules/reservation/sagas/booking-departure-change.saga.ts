import { Injectable } from '@nestjs/common';

import {
  WAIT_FOR_SIGNAL,
  type SagaDefinition,
} from '@common/saga-orchestration';

import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';

type DepartureChange = {
  bookingId: string;
  departureId: string;
  sourceDepartureId: string;
  processId?: string;
  collectionIds: string[];
};

@Injectable()
export class BookingDepartureChangeSaga implements SagaDefinition<DepartureChange> {
  readonly name = 'BookingDepartureChangeSaga';
  readonly version = 1;
  readonly steps: SagaDefinition<DepartureChange>['steps'];

  constructor(
    configuration: BookingSagaConfiguration,
    payments: BookingPaymentService,
  ) {
    this.steps = [
      {
        name: 'syncBookingLimits',
        timeoutMs: 60 * 60_000,
        retry: {
          safe: true,
          manual: true,
          maxAttempts: configuration.syncAttempts,
        },
        onUnknown: 'resend',
        when: ({ input }) => input.collectionIds.length > 0,
        execute: async ({ input, runId, commandKey, signalToken }) => {
          const applied = await payments.syncDepartureChange(
            runId,
            { commandKey, signalToken },
            input.bookingId,
            input.collectionIds,
            input.processId,
          );

          if (!applied) {
            return WAIT_FOR_SIGNAL;
          }
        },
      },
    ];
  }
}
