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

describePostgres('manual bookings over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_create_test_${randomUUID().replaceAll('-', '')}`;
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

  async function read<TResult = BookingListResponse>(path: string) {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  it('starts empty and creates an email-only booking with immutable fares, age rules and creation history', async () => {
    expect(await read('')).toMatchObject({ items: [], total: 0 });

    const response = await create();

    expect(response.status).toBe(201);

    const saved = (await response.json()) as Booking;

    expect(saved).toMatchObject({
      ...body,
      code: 'DT-001',
      status: 'pending',
      adultPriceVnd: 7_900_000,
      childPriceVnd: 5_900_000,
      infantPriceVnd: 0,
      totalVnd: 21_700_000,
      guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
      createdBy: 'booking-staff',
    });
    expect(
      new Date(saved.holdExpiresAt).getTime() -
        new Date(saved.createdAt).getTime(),
    ).toBe(86_400_000);

    await postgres.query('UPDATE departures SET price_vnd = 1 WHERE id = $1', [
      departureId,
    ]);
    await postgres.query(
      'UPDATE tours SET child_min_age = 3, adult_min_age = 14 WHERE id = $1',
      [tourId],
    );

    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      adultPriceVnd: 7_900_000,
      totalVnd: 21_700_000,
      guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
    });
    expect(
      await read<BookingHistoryList>(`/${saved.id}/history`),
    ).toMatchObject({
      items: [
        {
          action: 'created',
          actorUserId: 'booking-staff',
          createdAt: saved.createdAt,
        },
      ],
    });
    expect(await read<BookingDepartureList>('/departures')).toMatchObject({
      items: [
        {
          id: departureId,
          heldSeats: 4,
          confirmedSeats: 0,
          remainingSeats: 12,
        },
      ],
    });
  });

  it('rejects missing contact, missing adults, absent fares, closed trips and invalid holds without saving a booking', async () => {
    const id = await departure(10, '2030-01-12', null, null);
    const input = { ...body, departureId: id };
    const cases = [
      { ...input, email: undefined },
      { ...input, adultCount: 0 },
      { ...input, childCount: 0 },
      { ...input, infantCount: 0 },
      {
        ...input,
        childCount: 0,
        infantCount: 0,
        holdExpiresAt: '2020-01-01T00:00:00Z',
      },
      {
        ...input,
        childCount: 0,
        infantCount: 0,
        holdExpiresAt: '2030-01-12T00:00:00+07:00',
      },
      {
        ...input,
        childCount: 0,
        infantCount: 0,
        departureId: await departure(10, '2030-01-12', 0, 0, 'closed'),
      },
    ];

    for (const value of cases) {
      expect((await create(value)).status).toBe(400);
    }

    expect(
      (
        await create({
          ...input,
          childCount: 0,
          infantCount: 0,
          departureId: await departure(10, '2029-12-01'),
        })
      ).status,
    ).toBe(403);

    const valid = await create({
      ...input,
      name: 'Phone only',
      email: undefined,
      phoneNumber: '0901234567',
      childCount: 0,
      infantCount: 0,
    });

    expect(valid.status).toBe(201);
    expect(await valid.json()).toMatchObject({
      name: 'Phone only',
      phoneNumber: '0901234567',
      totalVnd: 15_800_000,
    });
    const options = await read<BookingDepartureList>('/departures');

    expect(
      options.items.find((item: { id: string }) => item.id === id),
    ).toMatchObject({ heldSeats: 2, remainingSeats: 8 });
  });

  it('serializes competing bookings for the final seats and releases only expired holds', async () => {
    const id = await departure(3);
    const input = {
      ...body,
      departureId: id,
      adultCount: 2,
      childCount: 0,
      infantCount: 0,
      holdExpiresAt: '2029-12-01T04:00:00Z',
    };
    const results = await Promise.all([create(input), create(input)]);

    expect(results.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const options = await read<BookingDepartureList>('/departures');

    expect(
      options.items.find((item: { id: string }) => item.id === id),
    ).toMatchObject({ heldSeats: 2, remainingSeats: 1 });
    const priorTime = now;
    now = new Date('2029-12-01T04:00:00Z');

    try {
      const released = await read<BookingDepartureList>('/departures');

      expect(
        released.items.find((item: { id: string }) => item.id === id),
      ).toMatchObject({ heldSeats: 0, remainingSeats: 3 });
      expect(
        (await create({ ...input, holdExpiresAt: undefined })).status,
      ).toBe(201);
    } finally {
      now = priorTime;
    }
  });

  it('replays a lost response once, checks permission before replay and scopes keys by staff and content', async () => {
    const key = randomUUID();
    const id = await departure();
    const input = {
      ...body,
      name: 'Retry booking',
      departureId: id,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
    };

    await expect(
      create(input, { 'Idempotency-Key': key, 'x-test-drop-response': 'true' }),
    ).rejects.toThrow();

    const listed = await read('?search=Retry%20booking');
    const saved = listed.items[0];
    const replay = await create(input, { 'Idempotency-Key': key });

    expect(listed.total).toBe(1);
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(saved);
    expect(
      await read<BookingHistoryList>(`/${saved.id}/history`),
    ).toMatchObject({
      items: [{ action: 'created' }],
    });
    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
    ).toHaveLength(1);
    expect(
      (
        await create(input, {
          'Idempotency-Key': key,
          'x-test-read-only': 'true',
        })
      ).status,
    ).toBe(403);
    expect(
      (await create(input, { 'Idempotency-Key': key, 'x-test-no-ui': 'true' }))
        .status,
    ).toBe(403);
    expect(
      (
        await fetch(`${base}/bookings/${saved.id}`, {
          headers: { 'x-test-no-read': 'true' },
        })
      ).status,
    ).toBe(403);
    const changed = await create(
      { ...input, adultCount: 2 },
      { 'Idempotency-Key': key },
    );

    expect(changed.status).toBe(409);
    expect(await changed.json()).toMatchObject({
      message: 'IDEMPOTENCY_CONFLICT',
    });
    const independent = await create(input, {
      'Idempotency-Key': key,
      'x-test-actor': 'second-staff',
    });

    expect(independent.status).toBe(201);
    expect(((await independent.json()) as Booking).code).not.toBe(saved.code);
    const options = await read<BookingDepartureList>('/departures');

    expect(
      options.items.find((item: { id: string }) => item.id === id),
    ).toMatchObject({ heldSeats: 2, remainingSeats: 8 });
  });

  it('limits default and chosen holds to 23:59 Vietnam time on the day before departure', async () => {
    const priorTime = now;
    now = new Date('2030-01-11T13:00:00.000Z');

    try {
      const id = await departure();
      const input = { ...body, departureId: id, childCount: 0, infantCount: 0 };
      const response = await create(input);

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        holdExpiresAt: '2030-01-11T16:59:00.000Z',
      });
      expect(
        (await create({ ...input, holdExpiresAt: '2030-01-11T16:59:01Z' }))
          .status,
      ).toBe(400);
      const chosen = await create({
        ...input,
        holdExpiresAt: '2030-01-11T16:00:00Z',
      });

      expect(chosen.status).toBe(201);
      expect(await chosen.json()).toMatchObject({
        holdExpiresAt: '2030-01-11T16:00:00.000Z',
      });
    } finally {
      now = priorTime;
    }
  });

  it('rolls back bookings and seats if recording history fails and continues codes beyond 999', async () => {
    const id = await departure();
    const input = {
      ...body,
      name: 'Atomic booking',
      departureId: id,
      childCount: 0,
      infantCount: 0,
    };
    const key = randomUUID();

    await postgres.query(`CREATE FUNCTION reject_booking_history() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Forced history failure'; END $$;
      CREATE TRIGGER reject_booking_history BEFORE INSERT ON booking_history FOR EACH ROW EXECUTE FUNCTION reject_booking_history()`);

    try {
      expect((await create(input, { 'Idempotency-Key': key })).status).toBe(
        500,
      );
      expect(await read('?search=Atomic%20booking')).toMatchObject({
        total: 0,
      });
      const options = await read<BookingDepartureList>('/departures');

      expect(
        options.items.find((item: { id: string }) => item.id === id),
      ).toMatchObject({ heldSeats: 0, remainingSeats: 10 });
    } finally {
      await postgres.query(
        'DROP TRIGGER reject_booking_history ON booking_history; DROP FUNCTION reject_booking_history()',
      );
    }

    await postgres.query(
      'ALTER TABLE bookings ALTER COLUMN code_number RESTART WITH 999',
    );
    const retried = await create(input, { 'Idempotency-Key': key });
    const next = await create(input);

    expect(retried.status).toBe(201);
    expect(next.status).toBe(201);
    expect(await retried.json()).toMatchObject({ code: 'DT-999' });
    expect(await next.json()).toMatchObject({ code: 'DT-1000' });
  });

  it('combines booking filters with contact search and paginates newest first in both locales', async () => {
    const trip = await departure(20, '2030-02-10');
    const otherTrip = await departure(20, '2030-02-11');
    const input = {
      ...body,
      email: 'filters@example.com',
      name: 'Filter Customer',
      phoneNumber: '0912345000',
      departureId: trip,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
    };
    const first = (await (await create(input)).json()) as Booking;
    const second = (await (
      await create({ ...input, name: 'Filter Latest' })
    ).json()) as Booking;
    await create({ ...input, departureId: otherTrip });

    for (const locale of ['vi', 'en']) {
      const query = new URLSearchParams({
        locale,
        status: 'pending',
        tourId,
        departureId: trip,
        search: '0912345000',
        createdFrom: '2029-12-01',
        createdTo: '2029-12-31',
        departureFrom: '2030-02-10',
        departureTo: '2030-02-10',
        limit: '1',
      });
      expect(await read(`?${query}`)).toMatchObject({
        items: [{ id: second.id }],
        total: 2,
      });

      for (const term of [first.code, 'filter customer']) {
        const searched = new URLSearchParams(query);
        searched.set('search', term);
        expect(await read(`?${searched}`)).toMatchObject({
          items: [{ id: first.id }],
          total: 1,
        });
      }

      for (const changes of [
        { tourId: randomUUID() },
        { createdFrom: '2030-01-01', createdTo: '2030-01-02' },
        { createdFrom: '2029-11-01', createdTo: '2029-11-30' },
      ]) {
        const excluded = new URLSearchParams(query);

        for (const [key, value] of Object.entries(changes)) {
          excluded.set(key, value);
        }

        expect(await read(`?${excluded}`)).toMatchObject({
          items: [],
          total: 0,
        });
      }

      const emailSearch = new URLSearchParams(query);
      emailSearch.set('search', 'FILTERS@EXAMPLE.COM');
      expect(await read(`?${emailSearch}`)).toMatchObject({
        items: [{ id: second.id }],
        total: 2,
      });

      query.set('page', '2');
      expect(await read(`?${query}`)).toMatchObject({
        items: [{ id: first.id }],
        total: 2,
      });
      query.set('status', 'confirmed');
      expect(await read(`?${query}`)).toMatchObject({ items: [], total: 0 });
      query.set('status', 'pending');
      query.set('departureFrom', '2030-02-11');
      query.set('departureTo', '2030-02-12');
      expect(await read(`?${query}`)).toMatchObject({ items: [], total: 0 });
    }
  });
  it('sorts filtered bookings before pagination and compares prices numerically', async () => {
    const trip = await departure(20, '2030-02-14');
    const input = { ...body, departureId: trip, childCount: 0, infantCount: 0 };
    const first = (await (
      await create({ ...input, name: 'An', adultCount: 1 })
    ).json()) as Booking;
    const second = (await (
      await create({ ...input, name: 'Bao', adultCount: 2 })
    ).json()) as Booking;
    const query = `?departureFrom=2030-02-14&departureTo=2030-02-14&status=pending&limit=1`;

    for (const sortBy of ['name', 'guests', 'totalVnd']) {
      expect(
        await read(`${query}&sortBy=${sortBy}&sortOrder=asc`),
      ).toMatchObject({ items: [{ id: first.id }], total: 2 });
      expect(
        await read(`${query}&sortBy=${sortBy}&sortOrder=desc`),
      ).toMatchObject({ items: [{ id: second.id }], total: 2 });
      expect(
        await read(`${query}&sortBy=${sortBy}&sortOrder=desc&page=2`),
      ).toMatchObject({ items: [{ id: first.id }], total: 2 });
    }
  });

  it('uses Vietnam booking dates and rejects invalid filter input and unauthorized reads', async () => {
    const priorTime = now;
    now = new Date('2029-12-05T18:00:00.000Z');

    try {
      const trip = await departure(10, '2030-02-15');
      const saved = (await (
        await create({
          ...body,
          departureId: trip,
          adultCount: 1,
          childCount: 0,
          infantCount: 0,
        })
      ).json()) as Booking;
      expect(
        await read(
          `?departureId=${trip}&createdFrom=2029-12-06&createdTo=2029-12-06`,
        ),
      ).toMatchObject({ items: [{ id: saved.id }], total: 1 });
      expect(
        await read(`?departureId=${trip}&createdTo=2029-12-05`),
      ).toMatchObject({ items: [], total: 0 });

      for (const query of [
        'status=unknown',
        'sortBy=invalid',
        'sortBy=name&sortOrder=invalid',
        'tourId=invalid',
        'createdFrom=2029-02-30',
        'departureTo=2030-01-01T00:00:00Z',
      ]) {
        expect((await fetch(`${base}/bookings?${query}`)).status).toBe(400);
      }

      for (const path of ['', `/${saved.id}`]) {
        expect(
          (
            await fetch(`${base}/bookings${path}`, {
              headers: { 'x-test-no-read': 'true' },
            })
          ).status,
        ).toBe(403);
      }

      expect((await fetch(`${base}/bookings/${saved.code}`)).status).toBe(400);
    } finally {
      now = priorTime;
    }
  });
});
