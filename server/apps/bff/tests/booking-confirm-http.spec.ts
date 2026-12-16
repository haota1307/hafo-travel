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
  BookingDepartureList,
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

describePostgres('manual confirmation over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_confirm_test_${randomUUID().replaceAll('-', '')}`;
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

  it('confirms a closed trip once, retains occupied seats and records the actor, time and note', async () => {
    const trip = await departure();
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;

    await postgres.query(
      "UPDATE departures SET status = 'closed' WHERE id = $1",
      [trip],
    );

    const confirm = () =>
      fetch(`${base}/bookings/${saved.id}/confirm?locale=en`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'confirm-staff',
        },
        body: JSON.stringify({ note: 'Agreed by phone' }),
      });
    now = new Date('2029-12-01T03:01:00.000Z');

    const response = await confirm();

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      status: 'confirmed',
      confirmedBy: 'confirm-staff',
      confirmedAt: now.toISOString(),
      confirmationNote: 'Agreed by phone',
    });
    expect((await confirm()).status).toBe(409);

    const history = await read<BookingHistoryList>(`/${saved.id}/history`);

    expect(history.items.map((item) => item.action)).toEqual([
      'created',
      'confirmed',
    ]);
    expect(JSON.parse(history.items[1].beforeJson ?? 'null')).toMatchObject({
      status: 'pending',
    });

    await postgres.query(
      "UPDATE departures SET status = 'open' WHERE id = $1",
      [trip],
    );

    const held = await create({
      ...body,
      departureId: trip,
      adultCount: 3,
      childCount: 0,
      infantCount: 0,
    });

    expect(held.status).toBe(201);
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ confirmedSeats: 4, heldSeats: 3, remainingSeats: 3 });
  });
  it('requires create and confirm permission for same-day bookings and saves them already confirmed', async () => {
    const trip = await departure(10, '2029-12-01');
    const input = { ...body, departureId: trip };

    expect((await create(input, { 'x-test-no-confirm': 'true' })).status).toBe(
      403,
    );
    expect((await create(input, { 'x-test-read-only': 'true' })).status).toBe(
      403,
    );
    expect(
      (await read()).items.filter((item) => item.departureId === trip),
    ).toHaveLength(0);

    const response = await create(input);

    expect(response.status).toBe(201);

    const saved = (await response.json()) as Booking;

    expect(saved).toMatchObject({
      status: 'confirmed',
      confirmedBy: 'booking-staff',
      confirmedAt: now.toISOString(),
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ heldSeats: 0, confirmedSeats: 4, remainingSeats: 6 });
  });
  it('rejects missing permission, expiration and changes after departure while preserving confirmed statistics', async () => {
    const trip = await departure(30);
    const response = await create({
      ...body,
      departureId: trip,
      adultCount: 20,
      childCount: 0,
      infantCount: 0,
      holdExpiresAt: '2029-12-01T04:00:00Z',
    });
    const saved = (await response.json()) as Booking;
    const confirm = (headers: Record<string, string> = {}) =>
      fetch(`${base}/bookings/${saved.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: '{}',
      });

    expect((await confirm({ 'x-test-no-confirm': 'true' })).status).toBe(403);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'pending',
    });

    const results = await Promise.all([confirm(), confirm()]);

    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);

    now = new Date('2030-01-13T03:00:00Z');

    expect((await confirm()).status).toBe(409);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'confirmed',
      adultCount: 20,
    });
    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items.filter(
        (item) => item.action === 'confirmed',
      ),
    ).toHaveLength(1);

    now = new Date('2029-12-01T03:00:00Z');

    const expired = (await (
      await create({
        ...body,
        departureId: trip,
        holdExpiresAt: '2029-12-01T04:00:00Z',
      })
    ).json()) as Booking;

    now = new Date('2029-12-01T04:00:00Z');

    expect(
      (
        await fetch(`${base}/bookings/${expired.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(409);
    expect(await read<Booking>(`/${expired.id}`)).toMatchObject({
      status: 'cancelled',
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ confirmedSeats: 20, heldSeats: 0, remainingSeats: 10 });
  });
  it('filters strictly below two hours and replaces the hold within the Vietnam cutoff', async () => {
    now = new Date('2029-12-19T13:00:00Z');
    const trip = await departure(10, '2029-12-20');
    const saved = (await (
      await create({
        ...body,
        departureId: trip,
        holdExpiresAt: '2029-12-19T15:00:00Z',
      })
    ).json()) as Booking;
    const extend = (
      holdExpiresAt: string,
      headers: Record<string, string> = {},
    ) =>
      fetch(`${base}/bookings/${saved.id}/extend-hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ holdExpiresAt }),
      });

    expect(
      (await read(`?status=expiring&departureId=${trip}`)).items,
    ).toHaveLength(0);
    now = new Date('2029-12-19T13:01:00Z');
    expect(
      (await read(`?status=expiring&departureId=${trip}`)).items.map(
        (item) => item.id,
      ),
    ).toEqual([saved.id]);
    expect(
      (await extend('2029-12-19T16:59:00Z', { 'x-test-no-update': 'true' }))
        .status,
    ).toBe(403);
    expect((await extend('2029-12-19T16:59:01Z')).status).toBe(400);
    expect((await extend('2029-12-19T16:59:00Z')).status).toBe(201);
    now = new Date('2029-12-19T15:00:00Z');
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'pending',
      holdExpiresAt: '2029-12-19T16:59:00.000Z',
    });
    now = new Date('2029-12-19T16:59:00Z');
    expect((await extend('2029-12-19T16:59:00Z')).status).toBe(409);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'cancelled',
    });
    const history = await read<BookingHistoryList>(`/${saved.id}/history`);
    expect(history.items.map((item) => item.action)).toEqual([
      'created',
      'hold_extended',
      'expired',
    ]);
    expect(history.items[2].actorUserId).toBe('system');
    expect(JSON.parse(history.items[2].afterJson)).toMatchObject({
      cancellationReason: 'hold_expired',
    });
    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
    ).toHaveLength(3);
  });

  it('expires without dashboard requests and preserves bookings confirmed before the deadline', async () => {
    now = new Date('2029-12-01T03:00:00Z');

    const trip = await departure(10);
    const input = {
      ...body,
      departureId: trip,
      holdExpiresAt: '2029-12-01T04:00:00Z',
    };
    const held = (await (await create(input)).json()) as Booking;
    const confirmed = (await (await create(input)).json()) as Booking;

    now = new Date('2029-12-01T03:59:59Z');

    expect(
      (
        await fetch(`${base}/bookings/${confirmed.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(201);

    now = new Date('2029-12-01T04:00:00Z');

    await new Promise((resolve) => setTimeout(resolve, 1200));

    now = new Date('2029-12-01T03:30:00Z');

    expect(await read<Booking>(`/${held.id}`)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    });
    expect(await read<Booking>(`/${confirmed.id}`)).toMatchObject({
      status: 'confirmed',
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ heldSeats: 0, confirmedSeats: 4, remainingSeats: 6 });
    expect(
      (await read<BookingHistoryList>(`/${held.id}/history`)).items.map(
        (item) => item.action,
      ),
    ).toEqual(['created', 'expired']);
    expect(
      (await read<BookingHistoryList>(`/${held.id}/history`)).items.filter(
        (item) => item.actorUserId === 'system',
      ),
    ).toHaveLength(1);
  });
});
