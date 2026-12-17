import { RedisProvider } from '@common/configuration/redis.config';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  Module,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { getRepositoryToken } from '@nestjs/typeorm';
import { InquiryEntity } from '@common/entities/inquiry.entity';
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
  BookingHistoryList,
} from '@common/interfaces/grpc/booking/v1/booking';

import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

@Module({})
class DatabaseModule {}

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const testAudit = mongoUri ? it : it.skip;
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
      Reflect.set(request, 'processId', request.get('x-test-process'));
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
          ...(request.get('x-test-read-only')
            ? []
            : [
                'booking.create',
                'booking.update',
                'booking.adjust_price',
                'booking.change_departure',
              ]),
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

  it('rolls back the booking, inquiry and pending event if the closure cannot be recorded', async () => {
    const inquiryId = randomUUID();
    const processId = randomUUID();

    await postgres.query(
      "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
      [inquiryId],
    );
    await postgres.query(
      "ALTER TABLE audit_outbox ADD CONSTRAINT fail_close CHECK(event->>'action' <> 'inquiry.update') NOT VALID",
    );

    try {
      const response = await create(
        { ...body, inquiryId, departureId: await departure() },
        { 'x-test-process': processId },
      );

      expect(response.status).toBe(500);
      expect(await inquiryStatus(inquiryId)).toBe('new');
      expect((await read(`?inquiryId=${inquiryId}`)).total).toBe(0);
      expect(
        await postgres.query(
          "SELECT event_id FROM audit_outbox WHERE event->>'processId'=$1",
          [processId],
        ),
      ).toHaveLength(0);
    } finally {
      await postgres.query(
        'ALTER TABLE audit_outbox DROP CONSTRAINT fail_close',
      );
    }
  });

  testAudit(
    'finds booking creation and edits by stable code and correlates only the first inquiry closure',
    async () => {
      const history = new AuditHistoryFixture(mongoUri);
      const inquiryId = randomUUID();
      const processId = randomUUID();
      const input = { ...body, departureId: await departure(20) };
      const headers = {
        'Idempotency-Key': randomUUID(),
        'x-test-process': processId,
      };

      await postgres.query(
        "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
        [inquiryId],
      );

      const direct = (await (await create(input)).json()) as Booking;
      const linked = (await (
        await create({ ...input, inquiryId }, headers)
      ).json()) as Booking;

      expect(
        await (await create({ ...input, inquiryId }, headers)).json(),
      ).toMatchObject({ id: linked.id });

      const other = (await (
        await create({ ...input, inquiryId })
      ).json()) as Booking;

      const pending = await postgres.query(
        "SELECT event FROM audit_outbox WHERE event->>'processId'=$1",
        [processId],
      );

      expect(pending).toHaveLength(2);
      expect(JSON.stringify(pending)).not.toMatch(
        /Nguyễn An|an@example|Liên hệ|Consultation guest|guest@example/,
      );

      const edited = (await (await create(input)).json()) as Booking;

      const edit = async (
        path: string,
        payload: object,
        expectedStatus = 201,
      ) => {
        const processId = randomUUID();
        const response = await fetch(
          base + '/bookings/' + edited.id + '/' + path + '?locale=vi',
          {
            method: ['counts', 'passengers'].includes(path) ? 'PATCH' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-test-process': processId,
              'x-test-actor': 'booking-editor',
            },
            body: JSON.stringify(payload),
          },
        );

        expect(response.status).toBe(expectedStatus);

        return processId;
      };

      const contact = {
        name: 'Private contact',
        email: body.email,
        note: body.note,
      };

      await postgres.query(
        "ALTER TABLE audit_outbox ADD CONSTRAINT fail_edit CHECK(event->>'action' <> 'booking.contact') NOT VALID",
      );

      try {
        await edit('contact', contact, 500);

        expect((await read<Booking>('/' + edited.id + '?locale=vi')).name).toBe(
          edited.name,
        );
      } finally {
        await postgres.query(
          'ALTER TABLE audit_outbox DROP CONSTRAINT fail_edit',
        );
      }

      const contactId = await edit('contact', contact);
      await edit('contact', contact);

      const passengers = {
        passengers: [
          {
            name: 'Private passenger',
            ageGroup: 'adult',
            note: 'Private message',
          },
        ],
      };
      const passengerId = await edit('passengers', passengers, 200);
      await edit('passengers', passengers, 200);

      const countsId = await edit(
        'counts',
        { adultCount: 3, childCount: 1, infantCount: 1 },
        200,
      );
      const priceId = await edit('adjust-price', {
        discountVnd: 123456,
        discountReason: 'Private discount',
      });
      await edit('change-departure', { departureId: await departure(1) }, 409);

      const destination = await departure(10, '2030-02-15');
      const moveId = await edit('change-departure', {
        departureId: destination,
        reason: 'Private reason',
      });
      await edit('change-departure', { departureId: destination });

      for (const locale of ['vi', 'en']) {
        expect(
          await read<Booking>('/' + edited.id + '?locale=' + locale),
        ).toMatchObject({
          code: edited.code,
          departureId: destination,
          name: contact.name,
          adultCount: 3,
          discountVnd: 123456,
          passengers: passengers.passengers,
        });
        const local = await read<BookingHistoryList>(
          '/' + edited.id + '/history?locale=' + locale,
        );
        expect(local.items.map((item) => item.action)).toEqual(
          expect.arrayContaining([
            'contact_updated',
            'passengers_updated',
            'counts_updated',
            'price_adjusted',
            'departure_changed',
          ]),
        );
        expect(JSON.stringify(local)).toContain('Private passenger');
      }

      const delivery = await Test.createTestingModule({
        imports: [
          {
            global: true,
            module: DatabaseModule,
            providers: [{ provide: DataSource, useValue: postgres }],
            exports: [DataSource],
          },
          auditKafkaModule('booking'),
          PostgresAuditModule.forRoot('booking'),
        ],
      }).compile();

      try {
        await history.start();
        await delivery.init();
        await waitForKafka(
          async () =>
            (await postgres.query('SELECT event_id FROM audit_outbox'))
              .length === 0,
          30000,
        );

        for (const saved of [direct, linked, other]) {
          const events = await history.events(saved.code);

          expect(events).toHaveLength(1);
          expect(events[0]).toMatchObject({
            action: 'booking.create',
            actor: { type: 'staff', userId: 'booking-staff' },
            target: { type: 'booking', id: saved.id, code: saved.code },
            occurredAt: saved.createdAt,
          });
          expect(await history.events(events[0].processId)).toHaveLength(
            saved === linked ? 2 : 1,
          );
        }

        const edits = await history.events(edited.code);

        expect(edits).toHaveLength(6);

        for (const [processId, action, fields] of [
          [contactId, 'booking.contact', [{ name: 'name' }]],
          [passengerId, 'booking.passengers', [{ name: 'passengers' }]],
          [
            countsId,
            'booking.counts',
            [
              { name: 'adultCount', before: '2', after: '3' },
              { name: 'totalVnd' },
            ],
          ],
          [
            priceId,
            'booking.price',
            [
              { name: 'discountVnd' },
              { name: 'discountReason' },
              { name: 'totalVnd' },
            ],
          ],
          [
            moveId,
            'booking.departure',
            [
              {
                name: 'departureCode',
                before: edited.departureCode,
                after: (await read<Booking>('/' + edited.id + '?locale=vi'))
                  .departureCode,
              },
              {
                name: 'departureDate',
                before: '2030-01-12',
                after: '2030-02-15',
              },
            ],
          ],
        ] as const) {
          expect(
            edits.find((event) => event.processId === processId),
          ).toMatchObject({
            action,
            actor: { type: 'staff', userId: 'booking-editor' },
            target: { type: 'booking', id: edited.id, code: edited.code },
            occurredAt: now.toISOString(),
            changes: { details: { fields } },
          });
        }

        expect(JSON.stringify(edits)).not.toMatch(
          /Private|an@example|"123456"/,
        );

        const pair = await history.events(processId);

        expect(pair).toHaveLength(2);
        expect(pair[0].eventId).not.toEqual(pair[1].eventId);
        expect(pair).toContainEqual(
          expect.objectContaining({
            action: 'booking.create',
            target: expect.objectContaining({ id: linked.id }),
          }),
        );
        expect(pair).toContainEqual(
          expect.objectContaining({
            action: 'inquiry.update',
            target: expect.objectContaining({ id: inquiryId }),
            changes: expect.objectContaining({
              details: {
                fields: [{ name: 'status', before: 'new', after: 'closed' }],
              },
            }),
          }),
        );
        expect(JSON.stringify(pair)).not.toMatch(
          /Nguyễn An|an@example|Liên hệ|Consultation guest|guest@example/,
        );
        expect(await history.events(inquiryId)).toHaveLength(1);
      } finally {
        await delivery.close();
        await history.close();
      }
    },
    60000,
  );
});
