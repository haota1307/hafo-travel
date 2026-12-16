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
import { of } from 'rxjs';
import { BookingCustomersController } from '@bff/booking/controllers/booking-customers.controller';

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

describePostgres('booking contacts over BFF HTTP and Booking gRPC', () => {
  const schema = `booking_contact_test_${randomUUID().replaceAll('-', '')}`;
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
      controllers: [BookingCustomersController, BookingsController],
      providers: [
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: {
            getService: () => ({
              listCustomers: () =>
                of({
                  customers: [
                    {
                      userId: 'customer-123',
                      fullName: 'Account name',
                      email: 'account@example.com',
                      phoneNumber: '0909999999',
                      status: 'active',
                      createdAt: '',
                      supportStaffId: 'private-staff',
                    },
                  ],
                }),
            }),
          },
        },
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
          ...(request.get('x-test-no-customer-read')
            ? []
            : ['customer.get_all']),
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

  it('returns booking contact options from customer accounts with booking-create permission', async () => {
    expect(await read('/customers?search=Account')).toEqual({
      items: [
        {
          userId: 'customer-123',
          name: 'Account name',
          email: 'account@example.com',
          phoneNumber: '0909999999',
        },
      ],
    });
    const denied = await fetch(`${base}/bookings/customers`, {
      headers: { 'x-test-read-only': '1' },
    });
    expect(denied.status).toBe(403);
    expect(
      (
        await fetch(`${base}/bookings/customers`, {
          headers: { 'x-test-no-customer-read': '1' },
        })
      ).status,
    ).toBe(403);
  });

  it('warns about matching active contacts without creating and allows an explicit new booking with replay', async () => {
    const key = randomUUID();
    const first = await create(
      { ...body, phoneNumber: '0901234567' },
      { 'Idempotency-Key': key },
    );
    expect(first.status).toBe(201);
    const saved = (await first.json()) as Booking;
    const duplicates = await read<{ items: Booking[] }>(
      `/duplicates?departureId=${departureId}&email=AN%40example.com`,
    );
    expect(duplicates.items.map((item) => item.code)).toEqual([saved.code]);
    expect((await read()).total).toBe(1);
    expect(
      await read(
        `/duplicates?departureId=${departureId}&phoneNumber=0901234567`,
      ),
    ).toMatchObject({ items: [{ id: saved.id, code: saved.code }] });
    const otherTrip = await departure();
    expect(
      await read(`/duplicates?departureId=${otherTrip}&phoneNumber=0901234567`),
    ).toMatchObject({ items: [] });
    const secondKey = randomUUID();
    const second = await create({ ...body }, { 'Idempotency-Key': secondKey });
    expect(second.status).toBe(201);
    const additional = (await second.json()) as Booking;
    expect(additional.code).not.toBe(saved.code);
    expect(
      await (
        await create({ ...body }, { 'Idempotency-Key': secondKey })
      ).json(),
    ).toMatchObject({ id: additional.id });
    expect((await read()).total).toBe(2);
    expect((await create({ ...body, adultCount: 20 })).status).toBe(409);
    expect((await read()).total).toBe(2);
  });
  it('updates only the booking contact with history and enforces permission and departure-day cutoff', async () => {
    const trip = await departure();
    const created = await create({
      ...body,
      departureId: trip,
      customerUserId: 'customer-123',
    });
    const saved = (await created.json()) as Booking;
    const input = {
      name: 'Updated contact',
      phoneNumber: '0907777777',
      note: 'Private booking note',
    };
    const update = (headers = {}) =>
      fetch(`${base}/bookings/${saved.id}/contact?locale=en`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(input),
      });
    expect((await update({ 'x-test-no-update': '1' })).status).toBe(403);
    expect((await read<Booking>(`/${saved.id}`)).name).toBe(body.name);
    expect((await update()).status).toBe(201);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      ...input,
      customerUserId: 'customer-123',
    });
    expect(await read('/customers')).toMatchObject({
      items: [
        {
          name: 'Account name',
          email: 'account@example.com',
          phoneNumber: '0909999999',
        },
      ],
    });

    const history = await read<BookingHistoryList>(`/${saved.id}/history`);
    const changed = history.items.find(
      (item) => item.action === 'contact_updated',
    );
    expect(changed).toBeDefined();

    expect(JSON.parse(changed?.beforeJson ?? '{}')).toMatchObject({
      name: body.name,
      email: body.email,
    });
    expect(JSON.parse(changed?.afterJson ?? '{}')).toMatchObject(input);
    await fetch(`${base}/bookings/${saved.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    now = new Date('2030-01-12T16:59:59Z');
    expect((await update()).status).toBe(201);
    now = new Date('2030-01-12T17:00:00Z');
    expect((await update()).status).toBe(409);
    now = new Date('2029-12-01T03:00:00Z');
  });

  it('ignores expired bookings when checking duplicates and rejects contact edits', async () => {
    const trip = await departure();
    const created = await create({ ...body, departureId: trip });
    const saved = (await created.json()) as Booking;
    now = new Date(saved.holdExpiresAt);
    expect(
      await read(`/duplicates?departureId=${trip}&email=an%40example.com`),
    ).toMatchObject({ items: [] });
    const response = await fetch(`${base}/bookings/${saved.id}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Other',
        email: 'other@example.com',
        note: '',
      }),
    });
    expect(response.status).toBe(409);
    expect((await read<Booking>(`/${saved.id}`)).status).toBe('cancelled');
    expect(
      await read(`/duplicates?departureId=${trip}&email=an%40example.com`),
    ).toMatchObject({ items: [] });
    now = new Date('2029-12-01T03:00:00Z');
  });
});
