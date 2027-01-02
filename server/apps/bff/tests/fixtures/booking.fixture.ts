import { randomUUID } from 'node:crypto';

import {
  type ModuleMetadata,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import type { Request, RequestHandler } from 'express';
import { DataSource, type DataSourceOptions } from 'typeorm';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { SagaOrchestrationWorker } from '@common/saga-orchestration';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';

import { BookingsController } from '@bff/booking/controllers/bookings.controller';
import { freePort } from '@bff/test/fixtures/network.fixture';
import {
  BookingSagaOptions,
  bookingSagaProviders,
} from '@booking/reservation/sagas/booking-saga.providers';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingRefundService } from '@booking/reservation/services/booking-refund.service';
import { BookingPaymentUpdatesService } from '@booking/reservation/services/booking-payment-updates.service';
import { BookingClock } from '@booking/common/booking-clock';
import { ReservationController } from '@booking/reservation/controllers/reservation.controller';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import { ReservationReadRepository } from '@booking/reservation/repositories/reservation-read.repository';
import { ReservationRepository } from '@booking/reservation/repositories/reservation.repository';
import { BookingHoldExpiryService } from '@booking/reservation/services/booking-hold-expiry.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { BookingChangeService } from '@booking/reservation/services/booking-change.service';
import { BookingPaymentSyncService } from '@booking/reservation/services/booking-payment-sync.service';
import { TourReviewService } from '@booking/reservation/services/tour-review.service';
import { BookingHoldService } from '@booking/reservation/services/booking-hold.service';
import { ReservationService } from '@booking/reservation/services/reservation.service';
import { SagaInterventionService } from '@booking/reservation/services/saga-intervention.service';
import { bookingCreateMigrations } from '@booking/test/booking-migrations';

const databaseUrl = process.env['BOOKING_TEST_DATABASE_URL'];
export const describePostgres = databaseUrl ? describe : describe.skip;

type TestModule = Pick<ModuleMetadata, 'controllers' | 'providers' | 'imports'>;

type BookingSetup = {
  now: () => Date;
  permissions: (request: Request) => string[];
  roleName?: (request: Request) => string;
  runExpiryWorker?: boolean;
  rpc?: TestModule;
  http?: TestModule;
};

export function bookingFixture(
  database: Pick<DataSourceOptions, 'entities' | 'migrations'> = {},
) {
  const schema = `booking_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    extra: { options: `-c search_path=${schema}` },
    migrations: bookingCreateMigrations,
    ...database,
  });
  const tourId = randomUUID();
  const departureId = randomUUID();
  const body = {
    name: 'Nguyễn An',
    email: 'an@example.com',
    departureId,
    adultCount: 2,
    childCount: 1,
    infantCount: 1,
    note: 'Liên hệ buổi chiều',
  };
  let booking: INestMicroservice;
  let bff: INestApplication;
  let bookingClient: ClientGrpcProxy;
  let base: string;
  let setup: BookingSetup;

  async function initialize() {
    await root.initialize();
    await root.query(`CREATE SCHEMA "${schema}"`);
    await postgres.initialize();
    await postgres.runMigrations();
    await postgres.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
      tourId,
      'mountain-tour',
    ]);
    await postgres.query(
      `INSERT INTO departures (id, tour_id, departure_date, capacity, price_vnd, child_price_vnd, infant_price_vnd, status)
       VALUES ($1, $2, '2030-01-12', 16, 7900000, 5900000, 0, 'open')`,
      [departureId, tourId],
    );
  }

  async function start(optionsForTest: BookingSetup) {
    setup = optionsForTest;
    const {
      now,
      permissions,
      roleName,
      runExpiryWorker,
      rpc = {},
      http = {},
    } = setup;
    const options = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      imports: rpc.imports,
      controllers: [ReservationController, ...(rpc.controllers ?? [])],
      providers: [
        { provide: BookingClock, useValue: { now: () => new Date(now()) } },
        { provide: BookingPaymentService, useValue: null },
        {
          provide: BookingPaymentUpdatesService,
          useValue: { publish: async () => undefined },
        },
        ...bookingSagaProviders,
        BookingRefundService,
        ReservationService,
        BookingHoldService,
        BookingChangeService,
        BookingPaymentSyncService,
        TourReviewService,
        SagaInterventionService,
        TourMediaService,
        {
          provide: GRPC_SERVICES.MEDIA_SERVICE,
          useValue: { getService: () => ({}) },
        },
        ReservationRepository,
        ReservationReadRepository,
        BookingExpiryRepository,
        ...(runExpiryWorker ? [BookingHoldExpiryService] : []),
        ...(rpc.providers ?? []),
        { provide: DataSource, useValue: postgres },
      ],
    }).compile();

    booking = rpcModule.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    booking.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await booking.listen();

    bookingClient = new ClientGrpcProxy(options.options);
    const httpModule = await Test.createTestingModule({
      controllers: [...(http.controllers ?? []), BookingsController],
      providers: [
        ...(http.providers ?? []),
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });

    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, 'processId', request.get('x-test-process'));

      if (!request.get('x-test-unauthenticated')) {
        Reflect.set(
          request,
          'authExpiresAt',
          Date.now() + Number(request.get('x-test-ttl') ?? 120000),
        );
        Reflect.set(request, MetadataKeys.USER_DATA, {
          userId: request.get('x-test-actor') ?? 'booking-staff',
          email: request.get('x-test-email'),
          permissions: permissions(request),
          role: {
            id: 'test-role',
            name: roleName?.(request) ?? 'administrator',
          },
        });
      }

      if (request.get('x-test-drop-response')) {
        response.end = (() => response.destroy()) as typeof response.end;
      }

      next();
    };

    bff.use(authenticate);
    bff.useGlobalGuards(new PermissionGuard(bff.get(Reflector)));
    bff.useGlobalPipes(new ValidationPipe({ transform: true }));
    await bff.listen(0, '127.0.0.1');
    base = await bff.getUrl();

    return base;
  }

  async function shutdown() {
    await bff?.close();
    bookingClient?.close();
    await booking?.close();
  }

  async function restart() {
    await shutdown();

    return start(setup);
  }

  async function close() {
    await shutdown();

    if (postgres.isInitialized) {
      await postgres.destroy();
    }
    if (root.isInitialized) {
      await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await root.destroy();
    }
  }

  async function departure(
    capacity = 10,
    date = '2030-01-12',
    childPrice: number | null = 0,
    infantPrice: number | null = 0,
    status = 'open',
    departureTourId = tourId,
  ) {
    const id = randomUUID();

    await postgres.query(
      `INSERT INTO departures (id, tour_id, departure_date, capacity, price_vnd, child_price_vnd, infant_price_vnd, status)
       VALUES ($1, $2, $3, $4, 7900000, $5, $6, $7)`,
      [id, departureTourId, date, capacity, childPrice, infantPrice, status],
    );

    return id;
  }

  function expire() {
    return booking.get(BookingExpiryRepository).expire();
  }

  function create(
    input: Record<string, unknown> = body,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/bookings?locale=vi`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        ...headers,
      },
      body: JSON.stringify(input),
    });
  }

  return {
    get sagas() {
      return booking.get(BookingSagaOptions);
    },
    get client() {
      return bookingClient;
    },
    postgres,
    tourId,
    departureId,
    body,
    initialize,
    start,
    restart,
    cleanupSagas: () =>
      new SagaOrchestrationWorker(booking.get(BookingSagaOptions)).cleanup(),
    runAnotherSagaWorker: () =>
      new SagaOrchestrationWorker(booking.get(BookingSagaOptions)).runDue(),
    async activeRefund(refundId: string) {
      const { repository, refund, service } = booking.get(BookingSagaOptions);
      const runs = await repository.due(Number.MAX_SAFE_INTEGER, [refund]);
      const run = runs.find(
        ({ input }) => (input as { refundId: string }).refundId === refundId,
      );

      if (!run) {
        throw new Error('Expected an active refund');
      }

      return () => service.inspect(run.id);
    },
    async activeCancellation(departureId: string) {
      const { repository, cancellationBooking, service } =
        booking.get(BookingSagaOptions);
      const runs = await repository.due(Number.MAX_SAFE_INTEGER, [
        cancellationBooking,
      ]);
      const parentId = runs.find(
        (run) => run.groupKey === departureId && run.parentId,
      )?.parentId;

      if (!parentId) {
        throw new Error('Expected an active departure cancellation');
      }

      return {
        parent: () => service.inspect(parentId),
        children: () => service.children(parentId),
      };
    },
    async activeDepartureChange(bookingId: string) {
      const { repository, definitions, service } =
        booking.get(BookingSagaOptions);
      const runs = await repository.due(Number.MAX_SAFE_INTEGER, definitions);
      const run = runs.find(
        ({ name, input }) =>
          name === 'BookingDepartureChangeSaga' &&
          (input as { bookingId: string }).bookingId === bookingId,
      );

      if (!run) {
        throw new Error('Expected an active departure change');
      }

      return () => service.inspect(run.id);
    },
    async activeCheckout(bookingId: string) {
      const { repository, definitions } = booking.get(BookingSagaOptions);
      const runs = await repository.due(Number.MAX_SAFE_INTEGER, definitions);
      const run = runs.find(
        ({ input }) => (input as { bookingId: string }).bookingId === bookingId,
      );

      if (!run) {
        throw new Error('Expected active checkout');
      }

      return () => repository.find(run.id);
    },
    stopSagaWorker: () =>
      booking.get(SagaOrchestrationWorker).onModuleDestroy(),
    close,
    create,
    departure,
    expire,
  };
}
