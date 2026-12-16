import { RedisProvider } from '@common/configuration/redis.config';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { getRepositoryToken } from '@nestjs/typeorm';
import { InquiryEntity } from '@common/schemas/inquiry.entity';
import { InquiryController as InquiryHttpController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';
import { InquiryController } from '@booking/inquiry/controllers/inquiry.controller';
import { InquiryService } from '@booking/inquiry/services/inquiry.service';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';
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
import { bookingInquiryMigrations } from '@booking/test/booking-migrations';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  Booking,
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

describePostgres('bookings linked to inquiries over BFF HTTP', () => {
  const schema = `booking_create_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    extra: { options: `-c search_path=${schema}` },
    migrations: bookingInquiryMigrations,
    entities: [InquiryEntity],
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
  const now = new Date('2029-12-01T03:00:00.000Z');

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
      controllers: [ReservationController, InquiryController],
      providers: [
        { provide: BookingClock, useValue: { now: () => new Date(now) } },
        InquiryService,
        InquiryRepository,
        {
          provide: getRepositoryToken(InquiryEntity),
          useValue: postgres.getRepository(InquiryEntity),
        },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: { getService: () => ({}) },
        },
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
      controllers: [BookingsController, InquiryHttpController],
      providers: [
        InquiryCooldownService,
        {
          provide: RedisProvider,
          useValue: { createClient: () => ({ quit: async () => undefined }) },
        },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: { getService: () => ({}) },
        },
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'booking-staff',
        permissions: [
          ...(request.get('x-test-no-inquiry')
            ? []
            : ['UI:dashboard/inquiries', 'inquiry.get_all']),
          ...(request.get('x-test-no-related')
            ? []
            : ['tour.get_all', 'departure.get_all']),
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

  async function inquiryStatus(id: string) {
    const response = await fetch(`${base}/inquiries/${id}`);

    expect(response.status).toBe(200);

    return ((await response.json()) as { status: string }).status;
  }

  it('creates two linked bookings, closes the inquiry and keeps reverse lookup in both locales', async () => {
    const inquiryId = randomUUID();

    await postgres.query(
      "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
      [inquiryId],
    );

    const first = await create({ ...body, inquiryId });

    expect(first.status).toBe(201);

    const saved = (await first.json()) as Booking;

    expect(saved).toMatchObject({ inquiryId });
    expect(await inquiryStatus(inquiryId)).toBe('closed');

    const second = await create({ ...body, inquiryId });

    expect(second.status).toBe(201);

    const other = (await second.json()) as Booking;

    await postgres.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1",
      [saved.id],
    );

    expect(await inquiryStatus(inquiryId)).toBe('closed');

    for (const locale of ['vi', 'en']) {
      const linked = await read<BookingListResponse>(
        `?locale=${locale}&inquiryId=${inquiryId}`,
      );

      expect(linked.total).toBe(2);
      expect(linked.items.map(({ code }) => code)).toEqual([
        other.code,
        saved.code,
      ]);
      expect(
        await read<Booking>(`/${saved.id}?locale=${locale}`),
      ).toMatchObject({ inquiryId });
    }
  });

  it('rejects missing related permissions and insufficient seats without changing the inquiry', async () => {
    const inquiryId = randomUUID();
    const smallDeparture = await departure(1);

    await postgres.query(
      "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
      [inquiryId],
    );

    for (const header of [
      'x-test-no-inquiry',
      'x-test-no-related',
      'x-test-read-only',
    ]) {
      const denied = await create({ ...body, inquiryId }, { [header]: '1' });

      expect(denied.status).toBe(403);
    }

    expect(await inquiryStatus(inquiryId)).toBe('new');

    const full = await create({
      ...body,
      departureId: smallDeparture,
      inquiryId,
    });

    expect(full.status).toBe(409);
    expect(await inquiryStatus(inquiryId)).toBe('new');
    expect(
      (await read<BookingListResponse>(`?inquiryId=${inquiryId}`)).total,
    ).toBe(0);
  });
});
