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

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';
import { BookingClock } from '@booking/reservation/repositories/reservation.repository';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  Departure,
  DepartureListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import { DepartureEntity } from '@common/schemas/departure.entity';
import { TourEntity } from '@common/schemas/tour.entity';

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

describePostgres('departure creation over HTTP and Booking gRPC', () => {
  const schema = `departure_create_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    entities: [TourEntity, DepartureEntity],
    extra: { options: `-c search_path=${schema}` },
    migrations: bookingCreateMigrations,
  });
  const input = {
    tourId: randomUUID(),
    departureDate: '2030-01-12',
    capacity: 16,
    priceVnd: 2_900_000,
    childPriceVnd: 0,
    infantPriceVnd: null,
    status: 'open',
  };
  let booking: INestMicroservice;
  let bff: INestApplication;
  let bookingClient: ClientGrpcProxy;
  let base: string;

  beforeAll(async () => {
    await root.initialize();
    await root.query(`CREATE SCHEMA "${schema}"`);
    await postgres.initialize();
    await postgres.runMigrations();
    await postgres.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
      input.tourId,
      'mountain-tour',
    ]);

    const options = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      controllers: [DepartureController],
      providers: [
        DepartureService,
        DepartureRepository,
        BookingClock,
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
      controllers: [DeparturesController],
      providers: [
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'departure-staff-a',
        permissions: [
          PERMISSION.UI_DASHBOARD_DEPARTURES,
          PERMISSION.DEPARTURE_GET_ALL,
          ...(request.get('x-test-read-only')
            ? []
            : [PERMISSION.DEPARTURE_CREATE, PERMISSION.DEPARTURE_UPDATE]),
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
    body = input,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/departures?locale=vi`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {}),
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  async function list(departureDate: string) {
    const query = new URLSearchParams({ locale: 'vi', search: departureDate });
    const response = await fetch(`${base}/departures?${query}`);

    expect(response.status).toBe(200);

    return (await response.json()) as DepartureListResponse;
  }

  it('returns the original departure code after the committed response is lost', async () => {
    const key = randomUUID();

    await expect(
      create(key, input, { 'x-test-drop-response': 'true' }),
    ).rejects.toThrow();

    const saved = await list(input.departureDate);

    expect(saved).toMatchObject({
      total: 1,
      items: [
        {
          code: expect.any(String),
          tourId: input.tourId,
          departureDate: input.departureDate,
          childPriceVnd: 0,
        },
      ],
    });

    const read = await fetch(
      `${base}/departures/${saved.items[0].id}?locale=vi`,
    );
    expect(read.status).toBe(200);
    const original = (await read.json()) as Departure;
    const replay = await create(key);

    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(original);
    expect(await list(input.departureDate)).toEqual(saved);

    const edit = await fetch(`${base}/departures/${original.id}?locale=vi`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({ ...input, capacity: 24 }),
    });

    expect(edit.status).toBe(200);
    expect(await edit.json()).toMatchObject({ id: original.id, capacity: 24 });

    const receipt = await create(key);

    expect(receipt.status).toBe(201);
    expect(await receipt.json()).toEqual(original);
    expect(await list(input.departureDate)).toMatchObject({
      total: 1,
      items: [{ id: original.id, code: original.code, capacity: 24 }],
    });
  });

  it('requires permission for replay and scopes the key to the actor and request content', async () => {
    const key = randomUUID();
    const body = { ...input, departureDate: '2030-01-13' };
    const created = await create(key, body);
    const changed = await create(key, { ...body, capacity: 24 });
    const denied = await create(key, body, { 'x-test-read-only': 'true' });

    expect(created.status).toBe(201);
    expect(changed.status).toBe(409);
    expect(await changed.json()).toMatchObject({
      message: 'IDEMPOTENCY_CONFLICT',
    });
    expect(denied.status).toBe(403);
    expect(await list(body.departureDate)).toMatchObject({ total: 1 });

    const nextActor = await create(key, body, {
      'x-test-actor': 'departure-staff-b',
    });
    const original = (await created.json()) as Departure;
    const independent = (await nextActor.json()) as Departure;

    expect(nextActor.status).toBe(201);
    expect(independent.id).not.toBe(original.id);
    expect(independent.code).not.toBe(original.code);
    expect(await list(body.departureDate)).toMatchObject({ total: 2 });
  });

  it('reports an in-progress request while a concurrent departure write is open', async () => {
    const key = randomUUID();
    const body = { ...input, departureDate: '2030-01-14' };
    const gateId = randomInt(1, 2 ** 31);
    const gate = postgres.createQueryRunner();

    await gate.connect();
    await gate.query('SELECT pg_advisory_lock(793, $1)', [gateId]);
    await postgres.query(`
      CREATE FUNCTION pause_departure_create() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        PERFORM pg_advisory_xact_lock(793, ${gateId});
        RETURN NEW;
      END $$;
      CREATE TRIGGER pause_departure_create BEFORE INSERT ON departures
        FOR EACH ROW EXECUTE FUNCTION pause_departure_create();
    `);
    const first = create(key, body);

    try {
      const limit = Date.now() + 2000;
      let waiting = false;

      while (!waiting && Date.now() < limit) {
        [{ waiting }] = await postgres.query(
          `SELECT EXISTS (SELECT 1 FROM pg_locks
             WHERE locktype = 'advisory' AND classid = 793 AND objid = $1
               AND objsubid = 2 AND NOT granted) AS waiting`,
          [gateId],
        );

        if (!waiting) {
          await setTimeout(10);
        }
      }

      expect(waiting).toBe(true);

      const pending = await create(key, body);
      const changed = await create(key, { ...body, capacity: 24 });

      expect(pending.status).toBe(409);
      expect(await pending.json()).toMatchObject({
        message: 'IDEMPOTENCY_IN_PROGRESS',
      });
      expect(changed.status).toBe(409);
      expect(await changed.json()).toMatchObject({
        message: 'IDEMPOTENCY_CONFLICT',
      });
    } finally {
      await gate.query('SELECT pg_advisory_unlock(793, $1)', [gateId]);
      await gate.release();
      await first;
      await postgres.query('DROP TRIGGER pause_departure_create ON departures');
      await postgres.query('DROP FUNCTION pause_departure_create()');
    }

    const created = await first;
    const replay = await create(key, body);

    expect(created.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(await created.json());
    expect(await list(body.departureDate)).toMatchObject({ total: 1 });
  });

  it('rolls back the departure if the successful result cannot be recorded', async () => {
    const key = randomUUID();
    const body = { ...input, departureDate: '2030-01-15' };

    await postgres.query(`
      CREATE FUNCTION fail_departure_create_result() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Forced rollback';
      END $$;
      CREATE TRIGGER fail_departure_create_result AFTER INSERT ON create_idempotency
        FOR EACH ROW EXECUTE FUNCTION fail_departure_create_result();
    `);

    try {
      const failed = await create(key, body);

      expect(failed.status).toBe(500);
      expect(await list(body.departureDate)).toMatchObject({ total: 0 });
    } finally {
      await postgres.query(
        'DROP TRIGGER fail_departure_create_result ON create_idempotency',
      );
      await postgres.query('DROP FUNCTION fail_departure_create_result()');
    }

    const retried = await create(key, { ...body, capacity: 24 });

    expect(retried.status).toBe(201);
    expect(await retried.json()).toMatchObject({ capacity: 24 });
    expect(await list(body.departureDate)).toMatchObject({ total: 1 });
  });

  it('allows separate departures for the same tour and date with independent or expired keys', async () => {
    const key = randomUUID();
    const body = { ...input, departureDate: '2030-01-16' };
    const first = await create(key, body);
    const independent = await create(randomUUID(), body);

    expect(first.status).toBe(201);
    expect(independent.status).toBe(201);

    const scheduled = await list(body.departureDate);

    expect(scheduled.total).toBe(2);
    expect(new Set(scheduled.items.map(({ code }) => code)).size).toBe(2);
    expect(scheduled.items.map(({ tourId }) => tourId)).toEqual([
      body.tourId,
      body.tourId,
    ]);

    await postgres.query(
      "UPDATE create_idempotency SET expires_at = statement_timestamp() - interval '1 second' WHERE key = $1",
      [key],
    );

    const expired = await create(key, { ...body, capacity: 24 });
    const originalClient = await create(undefined, body);

    expect(expired.status).toBe(201);
    expect(originalClient.status).toBe(201);

    const all = await list(body.departureDate);

    expect(all.total).toBe(4);
    expect(new Set(all.items.map(({ code }) => code)).size).toBe(4);
  });
});
