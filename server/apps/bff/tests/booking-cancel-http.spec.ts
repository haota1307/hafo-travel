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
  BookingDuplicateList,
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

describePostgres(
  'cancellation and rebooking over BFF HTTP and Booking gRPC',
  () => {
    const schema = `booking_cancel_test_${randomUUID().replaceAll('-', '')}`;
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
            ...(request.get('x-test-no-cancel') ? [] : ['booking.cancel']),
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

    it('cancels a closed departure once, records the reason and releases all seats', async () => {
      const trip = await departure();
      const saved = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;

      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [trip],
      );
      now = new Date('2029-12-01T03:01:00Z');

      const cancel = () =>
        fetch(`${base}/bookings/${saved.id}/cancel?locale=en`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'cancel-staff',
          },
          body: JSON.stringify({
            reason: 'customer_requested',
            note: 'Requested by phone',
          }),
        });
      const results = await Promise.all([cancel(), cancel()]);

      expect(results.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
        code: saved.code,
        status: 'cancelled',
        cancellationReason: 'customer_requested',
        cancellationNote: 'Requested by phone',
        cancelledBy: 'cancel-staff',
        cancelledAt: now.toISOString(),
      });

      const history = await read<BookingHistoryList>(`/${saved.id}/history`);

      expect(history.items.map((item) => item.action)).toEqual([
        'created',
        'cancelled',
      ]);
      expect(history.items[1].actorUserId).toBe('cancel-staff');
      expect(JSON.parse(history.items[1].beforeJson ?? '{}')).toMatchObject({
        status: 'pending',
      });
      expect(JSON.parse(history.items[1].afterJson)).toMatchObject({
        cancellationReason: 'customer_requested',
      });

      await postgres.query(
        "UPDATE departures SET status = 'open' WHERE id = $1",
        [trip],
      );

      expect(
        (await read<BookingDepartureList>('/departures')).items.find(
          (item) => item.id === trip,
        ),
      ).toMatchObject({ heldSeats: 0, confirmedSeats: 0, remainingSeats: 10 });
    });
    it('requires cancellation permission and a supported reason, and keeps cancelled bookings read only', async () => {
      const trip = await departure();
      const saved = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;
      const cancel = (
        input: Record<string, unknown>,
        headers: Record<string, string> = {},
      ) =>
        fetch(`${base}/bookings/${saved.id}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(input),
        });

      expect(
        (await cancel({ reason: 'other' }, { 'x-test-no-cancel': 'true' }))
          .status,
      ).toBe(403);
      expect((await cancel({})).status).toBe(400);
      expect((await cancel({ reason: 'hold_expired' })).status).toBe(400);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
      ).toHaveLength(1);
      expect((await cancel({ reason: 'duplicate' })).status).toBe(201);

      for (const action of ['confirm', 'extend-hold', 'adjust-price']) {
        const response = await fetch(`${base}/bookings/${saved.id}/${action}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            action === 'extend-hold'
              ? { holdExpiresAt: '2029-12-02T04:00:00Z' }
              : {},
          ),
        });

        expect([403, 409]).toContain(response.status);
      }

      expect(
        (await fetch(`${base}/bookings/${saved.id}`, { method: 'DELETE' }))
          .status,
      ).toBe(404);
      expect(
        (
          await fetch(`${base}/bookings/${saved.id}/passengers`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              passengers: [{ name: 'An', ageGroup: 'adult' }],
            }),
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await fetch(`${base}/bookings/${saved.id}/restore`, {
            method: 'POST',
          })
        ).status,
      ).toBe(404);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
      ).toHaveLength(2);
    });

    it('allows confirmed cancellation until the end of departure day in Vietnam, but rejects expired holds and later dates', async () => {
      now = new Date('2029-12-01T03:00:00Z');

      const trip = await departure(20);
      const saved = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;
      const later = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;
      const expired = (await (
        await create({
          ...body,
          departureId: trip,
          holdExpiresAt: '2029-12-01T04:00:00Z',
        })
      ).json()) as Booking;
      const action = (id: string, name: string) =>
        fetch(`${base}/bookings/${id}/${name}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'departure_cancelled' }),
        });

      expect((await action(saved.id, 'confirm')).status).toBe(201);
      expect((await action(later.id, 'confirm')).status).toBe(201);

      now = new Date('2029-12-01T04:00:00Z');

      expect((await action(expired.id, 'cancel')).status).toBe(409);
      expect(await read<Booking>(`/${expired.id}`)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'hold_expired',
      });

      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [trip],
      );
      now = new Date('2030-01-12T16:59:59.999Z');

      expect((await action(saved.id, 'cancel')).status).toBe(201);

      now = new Date('2030-01-12T17:00:00Z');

      expect((await action(later.id, 'cancel')).status).toBe(409);
      expect(await read<Booking>(`/${later.id}`)).toMatchObject({
        status: 'confirmed',
      });
      expect(
        (await read<BookingHistoryList>(`/${later.id}/history`)).items,
      ).toHaveLength(2);
    });

    it('creates a fresh booking from old information using current availability and prices without changing the source', async () => {
      now = new Date('2029-12-01T03:00:00Z');

      const trip = await departure(4);
      const old = (await (
        await create({
          ...body,
          departureId: trip,
          passengers: [{ name: 'An', ageGroup: 'adult' }],
        })
      ).json()) as Booking;
      const cancelled = await fetch(`${base}/bookings/${old.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'unpaid' }),
      });

      expect(cancelled.status).toBe(201);

      const source = await read<Booking>(`/${old.id}`);

      expect(
        await read<BookingDuplicateList>(
          `/duplicates?departureId=${trip}&email=an%40example.com`,
        ),
      ).toEqual({ items: [] });

      const input = {
        ...body,
        departureId: trip,
        passengers: source.passengers.map((passenger) => ({
          ...passenger,
          dateOfBirth: passenger.dateOfBirth || undefined,
          gender: passenger.gender || undefined,
        })),
      };

      expect((await create(input, { 'x-test-read-only': 'true' })).status).toBe(
        403,
      );

      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [trip],
      );

      expect((await create(input)).status).toBe(400);

      await postgres.query(
        "UPDATE departures SET status = 'open', price_vnd = 8000000 WHERE id = $1",
        [trip],
      );

      const response = await create(input);

      expect(response.status).toBe(201);

      const fresh = (await response.json()) as Booking;

      expect(fresh.id).not.toBe(old.id);
      expect(fresh.code).not.toBe(old.code);
      expect(
        await read<BookingDuplicateList>(
          `/duplicates?departureId=${trip}&email=an%40example.com`,
        ),
      ).toEqual({ items: [{ id: fresh.id, code: fresh.code }] });
      expect(fresh).toMatchObject({
        name: old.name,
        email: old.email,
        passengers: old.passengers,
        adultPriceVnd: 8000000,
        status: 'pending',
      });
      expect((await create(input)).status).toBe(409);
      expect(await read<Booking>(`/${old.id}`)).toEqual(source);
      expect(
        (await read<BookingHistoryList>(`/${old.id}/history`)).items,
      ).toHaveLength(2);
      expect(
        (await read<BookingDepartureList>('/departures')).items.find(
          (item) => item.id === trip,
        ),
      ).toMatchObject({ heldSeats: 4, confirmedSeats: 0, remainingSeats: 0 });
    });
  },
);
