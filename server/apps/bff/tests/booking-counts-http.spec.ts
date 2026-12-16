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

describePostgres('passenger counts over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_counts_test_${randomUUID().replaceAll('-', '')}`;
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
          'booking.change_departure',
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

  it('changes counts with saved fares and adjustments and reads back seats and history', async () => {
    const trip = await departure(10, '2030-01-12', 5900000, null);
    const saved = (await (
      await create({
        ...body,
        departureId: trip,
        infantCount: 0,
        discountVnd: 500000,
        discountReason: 'Discount',
        surchargeVnd: 300000,
        surchargeReason: 'Service',
      })
    ).json()) as Booking;
    await postgres.query(
      'UPDATE departures SET price_vnd = 9900000, infant_price_vnd = 0 WHERE id = $1',
      [trip],
    );
    const response = await fetch(
      `${base}/bookings/${saved.id}/counts?locale=en`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adultCount: 3, childCount: 1, infantCount: 1 }),
      },
    );
    expect(response.status).toBe(200);
    expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
      adultCount: 3,
      infantCount: 1,
      adultPriceVnd: 7900000,
      infantPriceVnd: 0,
      totalVnd: 29400000,
    });
    const options = await read<{
      items: { id: string; remainingSeats: number }[];
    }>('/departures?locale=en');
    expect(options.items.find((item) => item.id === trip)?.remainingSeats).toBe(
      5,
    );
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    expect(
      history.items.find((item) => item.action === 'counts_updated')
        ?.actorUserId,
    ).toBe('booking-staff');
  });

  function update(
    id: string,
    counts: Record<string, unknown>,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/bookings/${id}/counts?locale=en`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(counts),
    });
  }

  it('rejects missing permissions, invalid counts and missing fares without changing counts, seats or history', async () => {
    const trip = await departure(10, '2030-01-12', 5900000, null);
    const saved = (await (
      await create({ ...body, departureId: trip, infantCount: 0 })
    ).json()) as Booking;

    for (const [counts, headers, status] of [
      [
        { adultCount: 3, childCount: 1, infantCount: 0 },
        { 'x-test-no-update': '1' },
        403,
      ],
      [{ adultCount: 0, childCount: 1, infantCount: 0 }, {}, 400],
      [{ adultCount: 1.5, childCount: 1, infantCount: 0 }, {}, 400],
      [{ adultCount: 2, childCount: 1, infantCount: 1 }, {}, 400],
      [{ adultCount: 10, childCount: 1, infantCount: 0 }, {}, 409],
    ] as const) {
      expect((await update(saved.id, counts, headers)).status).toBe(status);
      expect(await read<Booking>(`/${saved.id}?locale=vi`)).toEqual(saved);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history?locale=vi`))
          .items,
      ).toHaveLength(1);
      const options = await read<{ remainingSeats: number }>(
        `/${saved.id}/count-options?locale=en`,
      );
      expect(options.remainingSeats).toBe(7);
    }
  });

  it('requires a reason for confirmed changes, releases only the difference on closed trips and retains newly saved fares', async () => {
    const trip = await departure(10, '2030-01-12', null, null);
    const saved = (await (
      await create({
        ...body,
        departureId: trip,
        adultCount: 3,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;
    await fetch(`${base}/bookings/${saved.id}/confirm?locale=vi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const counts = { adultCount: 2, childCount: 0, infantCount: 0 };
    expect((await update(saved.id, counts)).status).toBe(400);
    await postgres.query(
      "UPDATE departures SET status = 'closed', child_price_vnd = 5000000 WHERE id = $1",
      [trip],
    );
    expect(
      (await update(saved.id, { ...counts, reason: 'Smaller group' })).status,
    ).toBe(200);
    expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
      ...counts,
      totalVnd: 15800000,
      status: 'confirmed',
    });
    expect(await read(`/${saved.id}/count-options?locale=vi`)).toMatchObject({
      remainingSeats: 8,
      confirmedSeats: 2,
    });
    expect(
      (
        await update(saved.id, {
          adultCount: 3,
          childCount: 0,
          infantCount: 0,
          reason: 'More guests',
        })
      ).status,
    ).toBe(409);
    await postgres.query(
      "UPDATE departures SET status = 'open' WHERE id = $1",
      [trip],
    );
    expect(
      (
        await update(saved.id, {
          ...counts,
          childCount: 1,
          reason: 'Add child',
        })
      ).status,
    ).toBe(200);
    await postgres.query(
      'UPDATE departures SET child_price_vnd = 6000000 WHERE id = $1',
      [trip],
    );
    expect(
      (
        await update(saved.id, {
          ...counts,
          childCount: 2,
          reason: 'Another child',
        })
      ).status,
    ).toBe(200);
    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      childCount: 2,
      childPriceVnd: 5000000,
      totalVnd: 25800000,
    });
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    const change = history.items.find(
      (item) =>
        item.action === 'counts_updated' &&
        JSON.parse(item.afterJson).reason === 'Smaller group',
    );
    expect(JSON.parse(change?.afterJson ?? '{}')).toMatchObject({
      reason: 'Smaller group',
      adultCount: 2,
    });
  });

  it('serializes competing increases for final seats', async () => {
    const trip = await departure(5);
    const a = (await (
      await create({
        ...body,
        departureId: trip,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;
    const b = (await (
      await create({
        ...body,
        departureId: trip,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;
    const responses = await Promise.all(
      [a, b].map((item) =>
        update(item.id, { adultCount: 3, childCount: 0, infantCount: 0 }),
      ),
    );
    expect(responses.map((item) => item.status).sort()).toEqual([200, 409]);
    expect(await read(`/${a.id}/count-options?locale=en`)).toMatchObject({
      remainingSeats: 1,
      heldSeats: 4,
    });
  });

  it('rejects a count increase that waited while its booking moved to another departure', async () => {
    const source = await departure(4);
    const target = await departure(4);
    const saved = (await (
      await create({
        ...body,
        departureId: source,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      })
    ).json()) as Booking;
    const blocker = postgres.createQueryRunner();

    await blocker.connect();
    await blocker.startTransaction();
    await blocker.query('SELECT id FROM departures WHERE id = $1 FOR UPDATE', [
      source,
    ]);
    const [{ pid }] = await blocker.query('SELECT pg_backend_pid() AS pid');
    const waitForBlocked = async (count: number) => {
      const deadline = Date.now() + 5000;

      while (Date.now() < deadline) {
        const [{ waiting }] = await postgres.query<{ waiting: number }[]>(
          `SELECT count(*)::integer AS waiting FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) OR EXISTS (SELECT 1 FROM unnest(pg_blocking_pids(pid)) blocked(pid) WHERE $1 = ANY(pg_blocking_pids(blocked.pid)))`,
          [pid],
        );

        if (waiting >= count) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      throw new Error('Booking requests did not wait for the departure lock');
    };
    const moved = fetch(
      `${base}/bookings/${saved.id}/change-departure?locale=vi`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ departureId: target }),
      },
    );
    let changed: Promise<Response> | undefined;

    try {
      await waitForBlocked(1);
      changed = update(saved.id, {
        adultCount: 4,
        childCount: 0,
        infantCount: 0,
      });
      await waitForBlocked(2);
      await blocker.commitTransaction();

      expect((await moved).status).toBe(201);
      expect((await changed).status).toBe(409);
      expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
        departureId: target,
        adultCount: 1,
      });
      expect(await read(`/${saved.id}/count-options?locale=vi`)).toMatchObject({
        heldSeats: 1,
        remainingSeats: 3,
      });
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history?locale=vi`)).items
          .map((item) => item.action)
          .sort(),
      ).toEqual(['created', 'departure_changed']);
    } finally {
      if (blocker.isTransactionActive) {
        await blocker.rollbackTransaction();
      }

      await blocker.release();
      await Promise.allSettled([moved, ...(changed ? [changed] : [])]);
    }
  });

  it('prevents reducing below entered passengers or a negative adjusted total', async () => {
    const trip = await departure();
    const saved = (await (
      await create({
        ...body,
        departureId: trip,
        childCount: 0,
        infantCount: 0,
        discountVnd: 10000000,
        discountReason: 'Discount',
        passengers: [
          { name: 'An', ageGroup: 'adult' },
          { name: 'Binh', ageGroup: 'adult' },
        ],
      })
    ).json()) as Booking;
    expect(
      (await update(saved.id, { adultCount: 1, childCount: 0, infantCount: 0 }))
        .status,
    ).toBe(400);
    await fetch(`${base}/bookings/${saved.id}/passengers?locale=en`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passengers: [] }),
    });
    expect(
      (await update(saved.id, { adultCount: 1, childCount: 0, infantCount: 0 }))
        .status,
    ).toBe(400);
    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      adultCount: 2,
      totalVnd: 5800000,
    });
  });

  it('allows confirmed edits through the Vietnam departure day and blocks expired and past departures', async () => {
    const pending = (await (
      await create({ ...body, departureId: await departure() })
    ).json()) as Booking;
    const confirmed = (await (
      await create({ ...body, departureId: await departure() })
    ).json()) as Booking;
    await fetch(`${base}/bookings/${confirmed.id}/confirm?locale=vi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    try {
      now = new Date('2030-01-12T16:59:59Z');
      expect(
        (
          await update(confirmed.id, {
            adultCount: 3,
            childCount: 1,
            infantCount: 1,
            reason: 'Additional guest',
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await update(pending.id, {
            adultCount: 3,
            childCount: 1,
            infantCount: 1,
          })
        ).status,
      ).toBe(409);
      now = new Date('2030-01-12T17:00:00Z');
      expect(
        (
          await update(confirmed.id, {
            adultCount: 4,
            childCount: 1,
            infantCount: 1,
            reason: 'Too late',
          })
        ).status,
      ).toBe(409);
      expect(await read<Booking>(`/${confirmed.id}?locale=en`)).toMatchObject({
        adultCount: 3,
        status: 'confirmed',
      });
    } finally {
      now = new Date('2029-12-01T03:00:00.000Z');
    }
  });
});
