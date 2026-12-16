import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import { DataSource } from 'typeorm';

import { BookingsController } from '@bff/booking/controllers/bookings.controller';
import { ReservationController } from '@booking/reservation/controllers/reservation.controller';
import {
  BookingClock,
  ReservationRepository,
} from '@booking/reservation/repositories/reservation.repository';
import { ReservationService } from '@booking/reservation/services/reservation.service';
import { BookingHoldExpiryService } from '@booking/reservation/services/booking-hold-expiry.service';
import { bookingCreateMigrations } from '@booking/test/booking-migrations';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  Booking,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

const databaseUrl = process.env['BOOKING_TEST_DATABASE_URL'];
const describePostgres = databaseUrl ? describe : describe.skip;

function freePort(): Promise<number> {
  const server = createServer();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;

      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

describePostgres('booking history over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_history_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    extra: { options: `-c search_path=${schema}` },
    migrations: bookingCreateMigrations,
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
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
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

    const options = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      controllers: [ReservationController],
      providers: [
        { provide: BookingClock, useValue: { now: () => new Date(now) } },
        ReservationService,
        ReservationRepository,
        BookingHoldExpiryService,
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
      controllers: [BookingsController],
      providers: [
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'booking-staff',
        permissions: [
          ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
          ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
          ...(request.get('x-test-read-only') ? [] : ['booking.create']),
          ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
          ...(request.get('x-test-no-update') ? [] : ['booking.update']),
          ...(request.get('x-test-no-adjust') ? [] : ['booking.adjust_price']),
          'booking.cancel',
        ],
      });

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
  }, 20_000);

  afterAll(async () => {
    await bff?.close();
    bookingClient?.close();
    await booking?.close();

    if (postgres.isInitialized) {
      await postgres.destroy();
    }
    if (root.isInitialized) {
      await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await root.destroy();
    }
  }, 20_000);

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

  async function read<TResult = BookingListResponse>(path = '') {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  it('keeps creation and every recorded staff change readable after cancellation in both locales', async () => {
    const response = await create();
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    const operations: [string, string, Record<string, unknown>][] = [
      [
        'POST',
        'contact',
        { name: 'New contact', email: 'new@example.com', note: 'Call later' },
      ],
      [
        'PATCH',
        'passengers',
        { passengers: [{ name: 'Passenger one', ageGroup: 'adult' }] },
      ],
      ['POST', 'extend-hold', { holdExpiresAt: '2029-12-03T03:00:00.000Z' }],
      [
        'POST',
        'adjust-price',
        {
          discountVnd: 500000,
          discountReason: 'Group discount',
          surchargeVnd: 300000,
          surchargeReason: 'Transfer',
        },
      ],
      ['PATCH', 'counts', { adultCount: 3, childCount: 1, infantCount: 1 }],
      ['POST', 'confirm', { note: 'Agreed by phone' }],
      [
        'PATCH',
        'counts',
        {
          adultCount: 2,
          childCount: 1,
          infantCount: 1,
          reason: 'One guest withdrew',
        },
      ],
      [
        'POST',
        'cancel',
        { reason: 'customer_requested', note: 'Customer called' },
      ],
    ];

    for (const [method, action, input] of operations) {
      now = new Date(now.getTime() + 1000);
      const changed = await fetch(
        `${base}/bookings/${saved.id}/${action}?locale=vi`,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'operator-42',
          },
          body: JSON.stringify(input),
        },
      );

      expect(changed.status).toBe(method === 'POST' ? 201 : 200);
    }

    for (const locale of ['vi', 'en']) {
      const { items } = await read<BookingHistoryList>(
        `/${saved.id}/history?locale=${locale}`,
      );

      expect(items.map((item) => item.action)).toEqual([
        'created',
        'contact_updated',
        'passengers_updated',
        'hold_extended',
        'price_adjusted',
        'counts_updated',
        'confirmed',
        'counts_updated',
        'cancelled',
      ]);
      expect(items[0]).toMatchObject({
        actorUserId: 'booking-staff',
        createdAt: '2029-12-01T03:00:00.000Z',
      });
      expect(JSON.parse(items[0].afterJson)).toMatchObject({
        code: saved.code,
        name: body.name,
      });
      expect(JSON.parse(items[1].beforeJson ?? '{}')).toMatchObject({
        name: body.name,
      });
      expect(JSON.parse(items[1].afterJson)).toMatchObject({
        name: 'New contact',
        note: 'Call later',
      });
      expect(JSON.parse(items[7].afterJson)).toMatchObject({
        reason: 'One guest withdrew',
        adultCount: 2,
      });
      expect(items[8]).toMatchObject({
        actorUserId: 'operator-42',
        createdAt: '2029-12-01T03:00:08.000Z',
      });
      expect(JSON.parse(items[8].beforeJson ?? '{}')).toMatchObject({
        status: 'confirmed',
      });
      expect(JSON.parse(items[8].afterJson)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'customer_requested',
        cancellationNote: 'Customer called',
      });
    }

    for (const denied of ['x-test-no-read', 'x-test-no-ui']) {
      const deniedResponse = await fetch(
        `${base}/bookings/${saved.id}/history`,
        { headers: { [denied]: '1' } },
      );

      expect(deniedResponse.status).toBe(403);
      expect(await deniedResponse.text()).not.toContain('New contact');
    }

    for (const method of ['POST', 'PATCH', 'DELETE']) {
      expect(
        (await fetch(`${base}/bookings/${saved.id}/history`, { method }))
          .status,
      ).toBe(404);
    }

    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
    ).toHaveLength(9);
  });

  it('records automatic expiration as a system action with a cancellation reason', async () => {
    const response = await create();
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    now = new Date(saved.holdExpiresAt);
    const { items } = await read<BookingHistoryList>(`/${saved.id}/history`);

    expect(items).toHaveLength(2);
    expect(items[1]).toMatchObject({
      action: 'expired',
      actorUserId: 'system',
      createdAt: now.toISOString(),
    });
    expect(JSON.parse(items[1].beforeJson ?? '{}')).toMatchObject({
      status: 'pending',
    });
    expect(JSON.parse(items[1].afterJson)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    });
  });
});
