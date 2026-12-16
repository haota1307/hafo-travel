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

describePostgres('passengers over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_passengers_test_${randomUUID().replaceAll('-', '')}`;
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

  it('stores an incomplete passenger list at creation without changing the twenty reserved seats or fare', async () => {
    const trip = await departure(30);
    const passengers = Array.from({ length: 12 }, (_, index) => ({
      name: `Guest ${index + 1}`,
      ageGroup: 'adult',
    }));
    const response = await create({
      ...body,
      departureId: trip,
      adultCount: 20,
      childCount: 0,
      infantCount: 0,
      passengers,
    });

    expect(response.status).toBe(201);

    const saved = (await response.json()) as Booking;

    expect(saved).toMatchObject({
      adultCount: 20,
      totalVnd: 158000000,
      passengers,
    });
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({ passengers });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ heldSeats: 20, remainingSeats: 10 });
  });
  it('updates passengers with permission and records before and after without affecting seats or fare', async () => {
    const trip = await departure(30);
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    const passengers = [
      {
        name: 'Adult',
        ageGroup: 'adult',
        dateOfBirth: '2018-01-12',
        gender: 'female',
        phoneNumber: '0901234567',
        note: 'Window seat',
      },
      { name: 'Child', ageGroup: 'child', dateOfBirth: '2028-01-12' },
      { name: 'Infant', ageGroup: 'infant', dateOfBirth: '2028-01-13' },
    ];
    const update = (headers: Record<string, string> = {}) =>
      fetch(`${base}/bookings/${saved.id}/passengers?locale=en`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ passengers }),
      });

    now = new Date(now.getTime() + 60_000);

    expect((await update({ 'x-test-no-update': 'true' })).status).toBe(403);
    expect((await update()).status).toBe(200);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      passengers,
      adultCount: 2,
      totalVnd: 15800000,
    });

    const history = await read<BookingHistoryList>(`/${saved.id}/history`);

    expect(history.items.map((item) => item.action)).toEqual([
      'created',
      'passengers_updated',
    ]);
    expect(history.items[1].actorUserId).toBe('booking-staff');
    expect(JSON.parse(history.items[1].beforeJson ?? 'null')).toMatchObject({
      passengers: [],
    });
    expect(JSON.parse(history.items[1].afterJson)).toMatchObject({
      passengers,
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ heldSeats: 4, remainingSeats: 26 });
  });

  it('validates exact birthdays, manual groups, group limits and the age rules saved on each booking', async () => {
    const trip = await departure(80);
    const input = { ...body, departureId: trip };
    const invalid = [
      [
        {
          name: 'Child turning two',
          ageGroup: 'infant',
          dateOfBirth: '2028-01-12',
        },
      ],
      [
        {
          name: 'Adult turning twelve',
          ageGroup: 'child',
          dateOfBirth: '2018-01-12',
        },
      ],
      [{ name: 'Unborn', ageGroup: 'infant', dateOfBirth: '2030-01-13' }],
      [{ name: '', ageGroup: 'adult' }],
      [{ name: 'Guest', ageGroup: 'senior' }],
      [{ name: 'Guest', ageGroup: 'adult', dateOfBirth: '2020-02-30' }],
      Array.from({ length: 3 }, () => ({ name: 'Adult', ageGroup: 'adult' })),
    ];

    for (const passengers of invalid) {
      expect((await create({ ...input, passengers })).status).toBe(400);
    }

    await postgres.query(
      'UPDATE tours SET adult_min_age = 14, child_min_age = 2 WHERE id = $1',
      [tourId],
    );

    const response = await create({
      ...input,
      passengers: [
        { name: 'Twelve', ageGroup: 'child', dateOfBirth: '2018-01-12' },
      ],
    });

    expect(response.status).toBe(201);

    const saved = (await response.json()) as Booking;

    await postgres.query('UPDATE tours SET adult_min_age = 12 WHERE id = $1', [
      tourId,
    ]);

    const update = await fetch(`${base}/bookings/${saved.id}/passengers`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        passengers: [
          { name: 'Still child', ageGroup: 'child', dateOfBirth: '2018-01-12' },
          { name: 'Manual adult', ageGroup: 'adult' },
        ],
      }),
    });

    expect(update.status).toBe(200);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      guestAgeRules: { adultMinAge: 14 },
      passengers: [
        { name: 'Still child', ageGroup: 'child' },
        { name: 'Manual adult', ageGroup: 'adult' },
      ],
    });
  });

  it('locks passenger edits for cancelled, expired and past departures but allows the departure day', async () => {
    const trip = await departure(30);
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    const update = (passengers: unknown = []) =>
      fetch(`${base}/bookings/${saved.id}/passengers`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passengers }),
      });

    expect(
      (
        await update([
          { name: 'Wrong group', ageGroup: 'child', dateOfBirth: '2010-01-12' },
        ])
      ).status,
    ).toBe(400);
    expect((await update(null)).status).toBe(400);

    await postgres.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1",
      [saved.id],
    );

    expect((await update()).status).toBe(409);

    await postgres.query(
      "UPDATE bookings SET status = 'pending' WHERE id = $1",
      [saved.id],
    );
    now = new Date(saved.holdExpiresAt);

    expect((await update()).status).toBe(409);

    await postgres.query(
      "UPDATE bookings SET status = 'confirmed' WHERE id = $1",
      [saved.id],
    );
    now = new Date('2030-01-12T16:59:00Z');

    expect((await update()).status).toBe(200);

    now = new Date('2030-01-12T17:00:00Z');

    expect((await update()).status).toBe(409);
    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items.map(
        (item) => item.action,
      ),
    ).toEqual(['created', 'expired', 'passengers_updated']);
    now = new Date('2029-12-01T03:00:00Z');
  });
});
