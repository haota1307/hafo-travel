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

describePostgres('price adjustments over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_price_test_${randomUUID().replaceAll('-', '')}`;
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

  async function departure(
    capacity = 10,
    date = '2030-01-12',
    childPrice: number | null = 0,
    infantPrice: number | null = 0,
    status = 'open',
  ) {
    const id = randomUUID();

    await postgres.query(
      `INSERT INTO departures (id, tour_id, departure_date, capacity, price_vnd, child_price_vnd, infant_price_vnd, status)
       VALUES ($1, $2, $3, $4, 7900000, $5, $6, $7)`,
      [id, tourId, date, capacity, childPrice, infantPrice, status],
    );

    return id;
  }

  async function read<TResult = BookingListResponse>(path = '') {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  it('persists adjustments and fare snapshots and records later changes over HTTP', async () => {
    const input = {
      ...body,
      discountVnd: 500000,
      surchargeVnd: 300000,
      discountReason: 'Loyal customer',
      surchargeReason: 'Extra service',
    };
    const response = await create(input);
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    expect(saved.totalVnd).toBe(21500000);
    await postgres.query(
      'UPDATE departures SET price_vnd = 9900000 WHERE id = $1',
      [departureId],
    );
    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      totalVnd: 21500000,
      adultPriceVnd: 7900000,
      childPriceVnd: 5900000,
    });

    const updatedResponse = await fetch(
      `${base}/bookings/${saved.id}/adjust-price?locale=en`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discountVnd: 600000,
          surchargeVnd: 300000,
          discountReason: 'Revised discount',
          surchargeReason: 'Extra service',
        }),
      },
    );
    expect(updatedResponse.status).toBe(201);
    const updated = await read<Booking>(`/${saved.id}?locale=vi`);
    expect(updated).toMatchObject({
      totalVnd: 21400000,
      adultPriceVnd: 7900000,
      childPriceVnd: 5900000,
      discountVnd: 600000,
      surchargeVnd: 300000,
      discountReason: 'Revised discount',
      surchargeReason: 'Extra service',
    });
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    const change = history.items.find(
      (item) => item.action === 'price_adjusted',
    );
    expect(change?.actorUserId).toBe('booking-staff');
    expect(JSON.parse(change?.beforeJson ?? '{}')).toMatchObject({
      totalVnd: 21500000,
      discountVnd: 500000,
    });
    expect(JSON.parse(change?.afterJson ?? '{}')).toMatchObject({
      totalVnd: 21400000,
      discountReason: 'Revised discount',
    });
  });
  it('rejects forbidden, invalid and negative adjustments without changing the booking or history', async () => {
    const trip = await departure();
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    const input = {
      discountVnd: 100000,
      surchargeVnd: 0,
      discountReason: 'Discount',
      surchargeReason: '',
    };

    expect(
      (
        await create(
          { ...body, departureId: trip, ...input },
          { 'x-test-no-adjust': '1' },
        )
      ).status,
    ).toBe(403);

    for (const [adjustment, headers, expected] of [
      [input, { 'x-test-no-adjust': '1' }, 403],
      [{ ...input, discountReason: '   ' }, {}, 400],
      [{ ...input, discountVnd: 999999999 }, {}, 400],
      [{ ...input, discountVnd: -1 }, {}, 400],
      [{ ...input, surchargeVnd: 1.5, surchargeReason: 'Extra' }, {}, 400],
    ] as const) {
      const response = await fetch(
        `${base}/bookings/${saved.id}/adjust-price?locale=vi`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(adjustment),
        },
      );
      expect(response.status).toBe(expected);
      const current = await read<Booking>(`/${saved.id}?locale=vi`);
      expect(current).toEqual(saved);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history?locale=vi`))
          .items,
      ).toHaveLength(1);
    }
  });

  it('blocks adjustments on cancelled bookings and after the Vietnam departure day', async () => {
    const trip = await departure();
    const pending = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    const confirmed = (await (
      await create({ ...body, departureId: await departure() })
    ).json()) as Booking;
    expect(
      (
        await fetch(`${base}/bookings/${confirmed.id}/confirm?locale=vi`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(201);
    now = new Date('2030-01-12T17:00:00Z');

    try {
      for (const saved of [pending, confirmed]) {
        const before = await read<Booking>(`/${saved.id}?locale=vi`);
        const history = await read<BookingHistoryList>(
          `/${saved.id}/history?locale=vi`,
        );
        const response = await fetch(
          `${base}/bookings/${saved.id}/adjust-price?locale=en`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              discountVnd: 100000,
              discountReason: 'Discount',
            }),
          },
        );
        expect(response.status).toBe(409);
        expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
          totalVnd: before.totalVnd,
          status: before.status,
        });
        expect(
          (await read<BookingHistoryList>(`/${saved.id}/history?locale=vi`))
            .items,
        ).toEqual(history.items);
      }
    } finally {
      now = new Date('2029-12-01T03:00:00.000Z');
    }
  });
});
