import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';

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

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  TourDetail,
  TourListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import { ToursController } from '@bff/booking/controllers/tours.controller';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { TourLocaleEntity } from '@booking/catalog/entities/tour-locale.entity';
import { TourEntity } from '@booking/catalog/entities/tour.entity';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';

import { bookingCreateMigrations } from '@booking/test/booking-migrations';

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

describePostgres('tour creation over HTTP and Booking gRPC', () => {
  const schema = `tour_create_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    entities: [TourEntity, TourLocaleEntity],
    extra: { options: `-c search_path=${schema}` },
    migrations: bookingCreateMigrations,
  });
  let booking: INestMicroservice;
  let bff: INestApplication;
  let bookingClient: ClientGrpcProxy;
  let base: string;

  beforeAll(async () => {
    await root.initialize();
    await root.query(`CREATE SCHEMA "${schema}"`);
    await postgres.initialize();
    await postgres.runMigrations();

    const options = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      controllers: [CatalogController],
      providers: [
        CatalogService,
        CatalogRepository,
        TourMediaService,
        { provide: DataSource, useValue: postgres },
        {
          provide: GRPC_SERVICES.MEDIA_SERVICE,
          useValue: { getService: () => ({}) },
        },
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
      controllers: [ToursController],
      providers: [
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'tour-staff-a',
        permissions: [
          PERMISSION.UI_DASHBOARD_TOURS,
          PERMISSION.TOUR_GET_ALL,
          ...(request.get('x-test-read-only')
            ? []
            : [PERMISSION.TOUR_CREATE, PERMISSION.TOUR_UPDATE]),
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
    key: string | undefined,
    title: string,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/tours`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {}),
        ...headers,
      },
      body: JSON.stringify({ title, locationLabel: 'Đà Lạt', durationDays: 2 }),
    });
  }

  async function list(title: string) {
    const query = new URLSearchParams({ locale: 'vi', search: title });
    const response = await fetch(`${base}/tours?${query}`);

    expect(response.status).toBe(200);

    return (await response.json()) as TourListResponse;
  }

  it('replays the committed tour and its Vietnamese draft after response loss', async () => {
    const key = randomUUID();
    const title = 'Lost tour response';

    await expect(
      create(key, title, { 'x-test-drop-response': 'true' }),
    ).rejects.toThrow();

    const saved = await list(title);

    expect(saved).toMatchObject({
      total: 1,
      items: [{ slug: 'lost-tour-response', title }],
    });

    const read = await fetch(`${base}/tours/${saved.items[0].id}?locale=vi`);
    const original = (await read.json()) as TourDetail;
    const replay = await create(key, title);

    expect(read.status).toBe(200);
    expect(replay.status).toBe(201);
    expect(original).toMatchObject({
      locale: 'vi',
      version: 1,
      page: { title, locationLabel: 'Đà Lạt', durationDays: 2 },
    });
    expect(await replay.json()).toEqual(original);
    expect(await list(title)).toEqual(saved);

    const changed = await fetch(
      `${base}/tours/${saved.items[0].id}/drafts/vi`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: original.version,
          page: { ...original.page, description: 'Updated draft' },
        }),
      },
    );

    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({ version: 2 });

    const originalReceipt = await create(key, title);

    expect(originalReceipt.status).toBe(201);
    expect(await originalReceipt.json()).toEqual(original);
    expect(await list(title)).toMatchObject({
      total: 1,
      items: [
        {
          locales: expect.arrayContaining([
            expect.objectContaining({ locale: 'vi', version: 2 }),
          ]),
        },
      ],
    });
  });

  it('requires current create permission and scopes the result to the actor and request body', async () => {
    const key = randomUUID();
    const title = 'Tour permission';
    const created = await create(key, title);
    const conflict = await create(key, `${title} changed`);
    const denied = await create(key, title, { 'x-test-read-only': 'true' });

    expect(created.status).toBe(201);
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      message: 'IDEMPOTENCY_CONFLICT',
    });
    expect(denied.status).toBe(403);
    expect(await list(title)).toMatchObject({ total: 1 });

    const other = await create(key, title, { 'x-test-actor': 'tour-staff-b' });
    const original = (await created.json()) as TourDetail;
    const separate = (await other.json()) as TourDetail;

    expect(other.status).toBe(201);
    expect(separate.tour?.id).not.toBe(original.tour?.id);
    expect(separate.tour?.slug).toBe('tour-permission-2');
    expect(await list(title)).toMatchObject({ total: 2 });
  });

  it('reports an in-progress create while a concurrent request writes the draft', async () => {
    const key = randomUUID();
    const title = 'Concurrent tour';
    const gateId = randomInt(1, 2 ** 31);
    const gate = postgres.createQueryRunner();

    await gate.connect();
    await gate.query('SELECT pg_advisory_lock(792, $1)', [gateId]);
    await postgres.query(`
      CREATE FUNCTION pause_tour_create() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        PERFORM pg_advisory_xact_lock(792, ${gateId});
        RETURN NEW;
      END $$;
      CREATE TRIGGER pause_tour_create BEFORE INSERT ON tour_locales
        FOR EACH ROW EXECUTE FUNCTION pause_tour_create();
    `);
    const first = create(key, title);

    try {
      const limit = Date.now() + 2000;
      let waiting = false;

      while (!waiting && Date.now() < limit) {
        [{ waiting }] = await postgres.query(
          `SELECT EXISTS (SELECT 1 FROM pg_locks
             WHERE locktype = 'advisory' AND classid = 792 AND objid = $1
               AND objsubid = 2 AND NOT granted) AS waiting`,
          [gateId],
        );

        if (!waiting) {
          await setTimeout(10);
        }
      }

      expect(waiting).toBe(true);

      const pending = await create(key, title);
      const changed = await create(key, `${title} changed`);

      expect(pending.status).toBe(409);
      expect(await pending.json()).toMatchObject({
        message: 'IDEMPOTENCY_IN_PROGRESS',
      });
      expect(changed.status).toBe(409);
      expect(await changed.json()).toMatchObject({
        message: 'IDEMPOTENCY_CONFLICT',
      });
    } finally {
      await gate.query('SELECT pg_advisory_unlock(792, $1)', [gateId]);
      await gate.release();
      await first;
      await postgres.query('DROP TRIGGER pause_tour_create ON tour_locales');
      await postgres.query('DROP FUNCTION pause_tour_create()');
    }

    const created = await first;
    const replay = await create(key, title);

    expect(created.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(await created.json());
    expect(await list(title)).toMatchObject({ total: 1 });
  });

  it('rolls back both tour and draft when recording the successful result fails', async () => {
    const key = randomUUID();
    const title = 'Rolled back tour';

    await postgres.query(`
      CREATE FUNCTION fail_tour_create_result() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Forced rollback';
      END $$;
      CREATE TRIGGER fail_tour_create_result AFTER INSERT ON create_idempotency
        FOR EACH ROW EXECUTE FUNCTION fail_tour_create_result();
    `);

    try {
      expect((await create(key, title)).status).toBe(500);
      expect(await list(title)).toMatchObject({ total: 0 });
    } finally {
      await postgres.query(
        'DROP TRIGGER fail_tour_create_result ON create_idempotency',
      );
      await postgres.query('DROP FUNCTION fail_tour_create_result()');
    }

    const retried = await create(key, title);

    expect(retried.status).toBe(201);
    expect(await retried.json()).toMatchObject({
      tour: { slug: 'rolled-back-tour' },
      version: 1,
      page: { title },
    });
    expect(await list(title)).toMatchObject({ total: 1 });
  });

  it('creates independent tours with an expired key, a fresh key, or no key', async () => {
    const key = randomUUID();
    const title = 'Separate tour';
    const first = await create(key, title);

    expect(first.status).toBe(201);

    await postgres.query(
      "UPDATE create_idempotency SET expires_at = statement_timestamp() - interval '1 second' WHERE key = $1",
      [key],
    );

    const expired = await create(key, title);
    const separate = await create(randomUUID(), title);
    const originalClient = await create(undefined, title);

    expect(expired.status).toBe(201);
    expect(separate.status).toBe(201);
    expect(originalClient.status).toBe(201);

    const tours = await list(title);

    expect(tours.total).toBe(4);
    expect(tours.items.map(({ slug }) => slug).sort()).toEqual([
      'separate-tour',
      'separate-tour-2',
      'separate-tour-3',
      'separate-tour-4',
    ]);
  });
});
