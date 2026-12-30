import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import {
  PostgresSagaOrchestrationRepository,
  type SagaInstance,
  type SagaTransaction,
  type SagaDefinition,
  SagaOrchestrationRepository,
  type SagaOrchestrationModuleOptions,
  SagaOrchestrationService,
  SagaOrchestrationWorker,
} from '@common/saga-orchestration';
import { enqueueNotification } from '@common/notification-delivery/postgres';

import { interventionTarget } from '@booking/reservation/mappers/saga-detail.mapper';
import { BookingClock } from '@booking/common/booking-clock';
import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
import {
  DepartureCancellationSaga,
  DepartureCancellationBookingSaga,
} from '@booking/departure-operations/sagas/departure-cancellation.saga';
import { BookingReceiptRepository } from '@booking/reservation/repositories/booking-receipt.repository';
import { BookingCheckoutSaga } from '@booking/reservation/sagas/booking-checkout.saga';
import { BookingDepartureChangeSaga } from '@booking/reservation/sagas/booking-departure-change.saga';
import { BookingPaymentSettlementSaga } from '@booking/reservation/sagas/booking-payment-settlement.saga';
import { BookingRefundSaga } from '@booking/reservation/sagas/booking-refund.saga';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';

@Injectable()
export class BookingSagaOptions implements SagaOrchestrationModuleOptions {
  readonly definitions: SagaDefinition[];
  readonly service: SagaOrchestrationService;
  readonly settlement: BookingPaymentSettlementSaga;
  readonly refund: BookingRefundSaga;
  readonly cancellation = new DepartureCancellationSaga();
  readonly cancellationBooking: DepartureCancellationBookingSaga;
  readonly leaseMs: number;
  readonly maxRetryDelayMs: number;
  readonly batchSize: number;
  readonly concurrency: number;
  readonly groupConcurrency: number;
  readonly worker: { pollIntervalMs: number };

  constructor(
    readonly repository: SagaOrchestrationRepository,
    private readonly clock: BookingClock,
    checkout: BookingCheckoutSaga,
    departureChange: BookingDepartureChangeSaga,
    configuration: BookingSagaConfiguration,
    payments: BookingPaymentService,
    receipts: BookingReceiptRepository,
    updates: BookingPaymentUpdatesService,
    database: DataSource,
  ) {
    this.leaseMs = configuration.leaseMs;
    this.maxRetryDelayMs = configuration.maxRetryDelayMs;
    this.batchSize = configuration.batchSize;
    this.concurrency = configuration.concurrency;
    this.groupConcurrency = configuration.groupConcurrency;
    this.worker = { pollIntervalMs: configuration.pollIntervalMs };
    this.service = new SagaOrchestrationService(this);
    this.refund = new BookingRefundSaga(database, payments, configuration);
    this.settlement = new BookingPaymentSettlementSaga(
      payments,
      receipts,
      updates,
      this.service,
      configuration,
    );
    this.cancellationBooking = new DepartureCancellationBookingSaga(
      database,
      configuration,
      payments,
    );
    this.definitions = [
      checkout,
      departureChange,
      this.settlement,
      this.refund,
      this.cancellation,
      this.cancellationBooking,
    ];

    for (const definition of this.definitions) {
      definition.retentionMs = configuration.retentionMs;
    }
  }

  readonly now = () => this.clock.now().getTime();

  readonly onIntervention = async (
    run: SagaInstance,
    transaction: SagaTransaction,
  ) => {
    const target = interventionTarget(run, this.definitions);

    if (!target) {
      return;
    }
    if (!('dataSource' in transaction)) {
      throw new Error('Expected a Booking transaction');
    }

    await enqueueNotification(transaction, {
      type: 'SAGA_INTERVENTION_REQUIRED',
      priority: 'ATTENTION',
      occurredAt: new Date(run.updatedAt).toISOString(),
      occurrenceId: run.id + ':' + run.revision,
      target: { kind: 'SAGA', id: run.id },
      data: { step: target.step, action: target.action },
    });
  };
}

export const bookingSagaServiceProviders = [
  BookingSagaConfiguration,
  {
    provide: SagaOrchestrationRepository,
    inject: [DataSource],
    useFactory: (database: DataSource) =>
      new PostgresSagaOrchestrationRepository(database),
  },
  BookingCheckoutSaga,
  BookingDepartureChangeSaga,
  BookingReceiptRepository,
  BookingSagaOptions,
  {
    provide: SagaOrchestrationService,
    inject: [BookingSagaOptions],
    useFactory: (options: BookingSagaOptions) => options.service,
  },
];

export const bookingSagaProviders = [
  ...bookingSagaServiceProviders,
  {
    provide: SagaOrchestrationWorker,
    inject: [BookingSagaOptions],
    useFactory: (options: BookingSagaOptions) =>
      new SagaOrchestrationWorker(options),
  },
];
