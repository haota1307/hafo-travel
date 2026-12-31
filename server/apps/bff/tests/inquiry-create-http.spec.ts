import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';

import { status as GrpcStatus } from '@grpc/grpc-js';
import {
  Controller,
  Module,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ClientGrpcProxy,
  GrpcMethod,
  RpcException,
  type GrpcOptions,
} from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import { Redis } from 'ioredis';
import { NEVER, type Observable } from 'rxjs';
import { DataSource } from 'typeorm';

import { KafkaService } from '@common/kafka';
import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { RedisProvider } from '@common/configuration/redis.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import {
  INQUIRY_SERVICE_NAME,
  type CreatePublicInquiryRequest,
  type Inquiry,
  type InquiryServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { requestGrpcData } from '@common/utils/rpc.util';
import {
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
  type ListInquiryOwnersRequest,
  type ListInquiryOwnersResponse,
} from '@common/interfaces/grpc/identity/v1/identity';
import { InquiryEntity } from '@common/entities/inquiry.entity';
import { TourEntity } from '@common/entities/tour.entity';

import { InquiryController as HttpInquiryController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';
import { InquiryController as RpcInquiryController } from '@booking/inquiry/controllers/inquiry.controller';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';
import { InquiryService } from '@booking/inquiry/services/inquiry.service';

import { bookingInquiryMigrations } from '@booking/test/booking-migrations';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const testAudit = mongoUri ? it : it.skip;
const databaseUrl = process.env['BOOKING_TEST_DATABASE_URL'];
const redisUrl = process.env['BOOKING_TEST_REDIS_URL'];
const describePostgres = databaseUrl ? describe : describe.skip;
const testRedis = redisUrl ? it : it.skip;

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

describePostgres('inquiries over HTTP and Booking gRPC', () => {
  const schema = `inquiry_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    entities: [InquiryEntity, TourEntity],
    extra: { options: `-c search_path=${schema}` },
    migrations: bookingInquiryMigrations,
  });
  const staff = { userId: 'staff-owner', name: 'Inquiry coordinator' };
  const listOwners = jest.fn(
    ({
      userId,
    }: ListInquiryOwnersRequest):
      ListInquiryOwnersResponse | Observable<ListInquiryOwnersResponse> => ({
      items: !userId || userId === staff.userId ? [staff] : [],
    }),
  );

  @Controller()
  class IdentityRpcFixture {
    @GrpcMethod(
      IDENTITY_SERVICE_NAME,
      IDENTITY_SERVICE_METHODS.LIST_INQUIRY_OWNERS,
    )
    listInquiryOwners(input: ListInquiryOwnersRequest) {
      return listOwners(input);
    }
  }

  let identity: INestMicroservice;
  let booking: INestMicroservice;
  let bff: INestApplication;
  let identityClient: ClientGrpcProxy;
  let bookingClient: ClientGrpcProxy;
  let redis: Redis;
  let base: string;
  const redisKeys = new Set<string>();

  beforeAll(async () => {
    await root.initialize();
    await root.query(`CREATE SCHEMA "${schema}"`);
    await postgres.initialize();
    await postgres.runMigrations();

    const identityOptions = grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const identityModule = await Test.createTestingModule({
      controllers: [IdentityRpcFixture],
    }).compile();
    identity = identityModule.createNestMicroservice<GrpcOptions>({
      ...identityOptions,
      logger: false,
    });
    await identity.listen();
    identityClient = new ClientGrpcProxy(identityOptions.options);

    const options = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      controllers: [RpcInquiryController],
      providers: [
        InquiryService,
        {
          provide: InquiryRepository,
          useValue: new InquiryRepository(
            postgres.getRepository(InquiryEntity),
          ),
        },
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: identityClient },
      ],
    }).compile();

    booking = rpcModule.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    booking.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await booking.listen();

    bookingClient = new ClientGrpcProxy(options.options);
    redis = new Redis(redisUrl ?? 'redis://127.0.0.1:6379', {
      lazyConnect: true,
    });
    const httpModule = await Test.createTestingModule({
      controllers: [HttpInquiryController],
      providers: [
        InquiryCooldownService,
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: identityClient },
        { provide: RedisProvider, useValue: { createClient: () => redis } },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'staff-a',
        permissions: [
          PERMISSION.UI_DASHBOARD_INQUIRIES,
          PERMISSION.INQUIRY_GET_ALL,
          ...(request.get('x-test-read-only')
            ? []
            : [
                PERMISSION.INQUIRY_CREATE,
                PERMISSION.INQUIRY_UPDATE,
                PERMISSION.INQUIRY_DELETE,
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

    if (redisKeys.size) {
      await redis.del(...redisKeys);
    }

    redis?.disconnect();
    bookingClient?.close();
    await booking?.close();
    identityClient?.close();
    await identity?.close();

    if (postgres.isInitialized) {
      await postgres.destroy();
    }
    if (root.isInitialized) {
      await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await root.destroy();
    }
  }, 20_000);

  beforeEach(() => {
    listOwners.mockClear();
  });

  function create(
    key: string | undefined,
    name: string,
    headers: Record<string, string> = {},
    processing: { ownerUserId?: string; note?: string } = {},
  ) {
    return fetch(`${base}/inquiries/manage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {}),
        ...headers,
      },
      body: JSON.stringify({
        name,
        email: 'inquiry@example.test',
        ...processing,
      }),
    });
  }

  function patch(
    id: string,
    changes: object,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/inquiries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(changes),
    });
  }

  it('queues one redacted staff creation per saved inquiry, including replay', async () => {
    const key = randomUUID();
    const processing = { ownerUserId: staff.userId, note: 'internal secret' };
    const name = 'Private inquiry name';
    const inquiry = (await (
      await create(key, name, {}, processing)
    ).json()) as Inquiry;
    await create(key, name, {}, processing);

    const entries = await postgres.query(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=$1",
      [inquiry.id],
    );

    expect(entries).toMatchObject([
      {
        event: {
          action: 'inquiry.create',
          actor: { type: 'staff', userId: 'staff-a' },
          changes: {
            details: {
              fields: expect.arrayContaining([
                { name: 'status', after: 'new' },
                { name: 'ownerUserId', after: staff.userId },
                { name: 'note' },
              ]),
            },
          },
        },
      },
    ]);
    expect(JSON.stringify(entries)).not.toMatch(
      /Private inquiry name|internal secret|inquiry@example/,
    );
  });

  it('groups changed inquiries by operation, skips no-ops and rolls back on audit failure', async () => {
    const ids = await Promise.all(
      ['First', 'Second'].map(
        async (name) =>
          ((await (await create(undefined, name)).json()) as Inquiry).id,
      ),
    );
    const headers = { 'x-test-actor': 'staff-editor' };
    await patch(ids[0], { status: 'working', note: 'private note' }, headers);
    await patch('bulk', { ids, status: 'working' }, headers);
    await patch('bulk', { ids, ownerUserId: staff.userId }, headers);
    await postgres.query(
      'ALTER TABLE audit_outbox ADD CONSTRAINT fail_write CHECK(false) NOT VALID',
    );

    try {
      expect((await patch(ids[0], { status: 'closed' })).status).toBe(500);
      expect(
        await (await fetch(base + '/inquiries/' + ids[0])).json(),
      ).toMatchObject({ status: 'working' });
      expect((await create(undefined, 'Rollback inquiry')).status).toBe(500);
      expect(
        await (
          await fetch(base + '/inquiries?search=Rollback%20inquiry')
        ).json(),
      ).toMatchObject({ total: 0 });
    } finally {
      await postgres.query(
        'ALTER TABLE audit_outbox DROP CONSTRAINT fail_write',
      );
    }

    const removed = await fetch(base + '/inquiries/bulk-delete', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    expect(removed.status).toBe(200);

    const entries = (await postgres.query(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=ANY($1) AND event->>'action'<>'inquiry.create' ORDER BY retry_at",
      [ids],
    )) as { event: AuditEvent }[];
    const events = entries.map(({ event }) => event);
    expect(events.map((e) => e.action)).toEqual([
      ...Array(4).fill('inquiry.update'),
      'inquiry.delete',
      'inquiry.delete',
    ]);
    expect(new Set(events.map((e) => e.processId)).size).toBe(4);
    expect(events.every((e) => e.actor?.userId === 'staff-editor')).toBe(true);
    expect(events[1].changes?.details?.fields).toEqual([
      { name: 'status', before: 'new', after: 'working' },
    ]);
    expect(JSON.stringify(events)).not.toContain('private note');
  });

  function ownerLookupUnavailable(): never {
    throw new RpcException({
      code: GrpcStatus.UNAVAILABLE,
      message: 'Identity temporarily unavailable',
    });
  }

  it('uses the caller’s retry policy when listing staff choices', async () => {
    listOwners.mockImplementationOnce(ownerLookupUnavailable);

    const options = await fetch(`${base}/inquiries/owners`);

    expect(options.status).toBe(200);
    expect(await options.json()).toMatchObject({ items: [staff] });
    expect(listOwners).toHaveBeenCalledTimes(2);

    listOwners.mockClear().mockImplementationOnce(ownerLookupUnavailable);

    const delegated = await fetch(`${base}/inquiries/owners`, {
      headers: { 'x-read-retry-budget-ms': '1000' },
    });

    expect(delegated.status).toBe(503);
    expect(listOwners).toHaveBeenCalledTimes(1);
  });

  it('creates one assigned inquiry after the staff lookup recovers', async () => {
    const name = 'Inquiry with recovering owner lookup';
    const processing = {
      ownerUserId: staff.userId,
      note: 'Follow up by email',
    };
    listOwners
      .mockImplementationOnce(ownerLookupUnavailable)
      .mockImplementationOnce(ownerLookupUnavailable);

    const created = await create(undefined, name, {}, processing);

    expect(created.status).toBe(201);
    expect(listOwners).toHaveBeenCalledTimes(3);
    const inquiry = (await created.json()) as Inquiry;
    const list = await fetch(
      `${base}/inquiries?search=${encodeURIComponent(name)}`,
    );

    expect(await list.json()).toMatchObject({
      total: 1,
      items: [{ id: inquiry.id, ownerName: staff.name, ...processing }],
    });
  });

  it('retries a failed owner lookup within one keyed create and replays without a lookup', async () => {
    const key = randomUUID();
    const name = 'Inquiry with keyed assignment';
    const processing = { ownerUserId: staff.userId, note: 'Call back today' };
    const listUrl = `${base}/inquiries?search=${encodeURIComponent(name)}`;
    listOwners
      .mockImplementationOnce(ownerLookupUnavailable)
      .mockImplementationOnce(ownerLookupUnavailable);

    const created = await create(key, name, {}, processing);
    const replayed = await create(key, name, {}, processing);

    expect(created.status).toBe(201);
    expect(replayed.status).toBe(201);
    expect(listOwners).toHaveBeenCalledTimes(3);
    const inquiry = (await created.json()) as Inquiry;

    expect(await replayed.json()).toEqual(inquiry);
    expect(await (await fetch(listUrl)).json()).toMatchObject({
      total: 1,
      items: [{ id: inquiry.id, ownerName: staff.name, ...processing }],
    });
  });

  it('returns a failed dependency and leaves the keyed create available for manual retry', async () => {
    const key = randomUUID();
    const name = 'Inquiry after exhausted owner lookup';
    const processing = { ownerUserId: staff.userId };
    const listUrl = `${base}/inquiries?search=${encodeURIComponent(name)}`;
    listOwners
      .mockImplementationOnce(ownerLookupUnavailable)
      .mockImplementationOnce(ownerLookupUnavailable)
      .mockImplementationOnce(ownerLookupUnavailable);

    const failed = await create(key, name, {}, processing);

    expect(failed.status).toBe(424);
    expect(await failed.json()).toMatchObject({
      message: 'INQUIRY_OWNER_LOOKUP_UNAVAILABLE',
    });
    expect(listOwners).toHaveBeenCalledTimes(3);
    expect(await (await fetch(listUrl)).json()).toMatchObject({ total: 0 });

    const recovered = await create(key, name, {}, processing);

    expect(recovered.status).toBe(201);
    expect(listOwners).toHaveBeenCalledTimes(4);
    expect(await (await fetch(listUrl)).json()).toMatchObject({ total: 1 });
  });

  it('preserves a single inquiry after a rejected assignment and saves after the lookup recovers', async () => {
    const created = await create(
      undefined,
      'Edit inquiry assignment',
      {},
      {
        note: 'Keep this note until saved',
      },
    );
    expect(created.status).toBe(201);
    const original = (await created.json()) as Inquiry;
    const changes = { ownerUserId: staff.userId, note: 'New note' };

    const forbidden = await patch(original.id, changes, {
      'x-test-read-only': 'true',
    });

    expect(forbidden.status).toBe(403);
    expect(listOwners).not.toHaveBeenCalled();

    const unavailable = await patch(original.id, {
      ...changes,
      ownerUserId: 'ineligible-staff',
    });

    expect(unavailable.status).toBe(400);
    expect(await unavailable.json()).toMatchObject({
      message: 'Select an active staff member',
    });
    expect(listOwners).toHaveBeenCalledTimes(1);
    expect(
      await (await fetch(`${base}/inquiries/${original.id}`)).json(),
    ).toEqual(original);

    listOwners
      .mockClear()
      .mockImplementationOnce(ownerLookupUnavailable)
      .mockImplementationOnce(ownerLookupUnavailable);

    const saved = await patch(original.id, changes);

    expect(saved.status).toBe(200);
    expect(listOwners).toHaveBeenCalledTimes(3);
    expect(
      await (await fetch(`${base}/inquiries/${original.id}`)).json(),
    ).toEqual({
      ...original,
      ...changes,
      ownerName: staff.name,
    });
  });

  it('keeps an omitted follow-up, rejects impossible dates and clears only an explicit blank', async () => {
    const original = (await (
      await create(undefined, 'Follow-up dates')
    ).json()) as Inquiry;
    const read = async () =>
      (await fetch(`${base}/inquiries/${original.id}`)).json();
    const followUp = '2032-02-29';
    const changes = {
      status: 'working',
      ownerUserId: staff.userId,
      note: 'Call back',
    };
    const assigned = { ...original, ...changes, ownerName: staff.name };

    expect((await patch(original.id, { followUp })).status).toBe(200);
    expect((await patch(original.id, changes)).status).toBe(200);
    expect(await read()).toEqual({ ...assigned, followUp });

    for (const invalid of ['2031-02-29', '0000-01-01']) {
      const response = await patch(original.id, {
        followUp: invalid,
        status: 'closed',
      });

      expect(response.status).toBe(400);
      expect(await read()).toEqual({ ...assigned, followUp });
    }

    expect((await patch(original.id, { followUp: '' })).status).toBe(200);
    expect(await read()).toEqual(assigned);
  });

  it('preserves contact, selection and ID error order for incomplete departures over gRPC', async () => {
    const inquiries =
      bookingClient.getService<InquiryServiceClient>(INQUIRY_SERVICE_NAME);
    const name = 'Partial departure';
    const contact = { name, retreatSlug: 'partial-departure' };
    const departureSelection = {
      departureId: 'invalid',
      departureDate: '2032-02-29',
      locale: 'vi',
      adultCount: 1,
      childCount: 0,
    };
    const request = {
      ...contact,
      email: 'inquiry@example.test',
      departureSelection,
    };

    await expect(
      requestGrpcData(inquiries.createPublicInquiry, {
        ...contact,
        departureSelection,
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Provide an email address or phone number',
    });
    await expect(
      requestGrpcData(inquiries.createPublicInquiry, request),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Invalid departure selection',
    });
    await expect(
      requestGrpcData(inquiries.createPublicInquiry, {
        ...request,
        departureSelection: { ...departureSelection, infantCount: 0 },
      }),
    ).rejects.toMatchObject({ status: 400, message: 'Invalid record ID' });

    const list = await fetch(
      `${base}/inquiries?search=${encodeURIComponent(name)}`,
    );

    expect(await list.json()).toMatchObject({ total: 0 });
  });

  it('preserves every inquiry when bulk owner lookup times out and assigns them after recovery', async () => {
    const first = await create(
      undefined,
      'Bulk owner inquiry one',
      {},
      {
        note: 'First original note',
      },
    );
    const second = await create(
      undefined,
      'Bulk owner inquiry two',
      {},
      {
        note: 'Second original note',
      },
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const originals = [
      (await first.json()) as Inquiry,
      (await second.json()) as Inquiry,
    ];
    const ownerUserId = staff.userId;
    const assignment = { ids: originals.map(({ id }) => id), ownerUserId };
    const listUrl = `${base}/inquiries?search=Bulk%20owner%20inquiry`;
    listOwners.mockImplementationOnce(() => NEVER);

    const expired = await patch('bulk', assignment);

    expect(expired.status).toBe(504);
    expect(listOwners).toHaveBeenCalledTimes(1);
    expect(await (await fetch(listUrl)).json()).toMatchObject({
      total: 2,
      items: expect.arrayContaining(originals),
    });

    listOwners
      .mockClear()
      .mockImplementationOnce(ownerLookupUnavailable)
      .mockImplementationOnce(ownerLookupUnavailable);

    const saved = await patch('bulk', assignment);

    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ updated: 2 });
    expect(listOwners).toHaveBeenCalledTimes(3);
    expect(await (await fetch(listUrl)).json()).toMatchObject({
      total: 2,
      items: expect.arrayContaining(
        originals.map((inquiry) => ({
          ...inquiry,
          ownerUserId,
          ownerName: staff.name,
        })),
      ),
    });
  }, 15_000);

  function testClientIp() {
    return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  }

  function createPublic(
    ip: string,
    key: string,
    name: string,
    headers: Record<string, string> = {},
    selection?: Pick<
      CreatePublicInquiryRequest,
      'departureSelection' | 'retreatSlug'
    >,
  ) {
    redisKeys.add(`inquiry:submit:${ip}`);
    redisKeys.add(`inquiry:attempt:${key}`);

    return fetch(`${base}/inquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        'X-Forwarded-For': ip,
        ...headers,
      },
      body: JSON.stringify({
        name,
        email: 'inquiry@example.test',
        ...selection,
      }),
    });
  }

  testRedis(
    'replays a public inquiry after response loss during the IP cooldown',
    async () => {
      const ip = testClientIp();
      const key = randomUUID();
      const name = 'Contact retry receipt';

      await expect(
        createPublic(ip, key, name, { 'x-test-drop-response': 'true' }),
      ).rejects.toThrow();

      const replay = await createPublic(ip, key, name);
      const list = await fetch(
        `${base}/inquiries?search=${encodeURIComponent(name)}`,
      );

      expect(replay.status).toBe(201);
      const result = (await replay.json()) as Pick<Inquiry, 'id'>;
      const guest = await postgres.query(
        "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=$1",
        [result.id],
      );

      expect(guest).toMatchObject([
        { event: { actor: { type: 'guest' }, action: 'inquiry.create' } },
      ]);
      expect(JSON.stringify(guest)).not.toContain(name);

      expect(await list.json()).toMatchObject({
        total: 1,
        items: [result],
      });
      expect((await createPublic(ip, randomUUID(), name)).status).toBe(429);

      await redis.del(`inquiry:attempt:${key}`);

      const fromNewIp = testClientIp();
      const replayFromNewIp = await createPublic(fromNewIp, key, name);

      expect(replayFromNewIp.status).toBe(201);
      expect(await replayFromNewIp.json()).toEqual(result);
      expect(
        (await createPublic(fromNewIp, randomUUID(), 'Independent inquiry'))
          .status,
      ).toBe(201);
      expect((await createPublic(fromNewIp, key, name)).status).toBe(201);

      const conflict = await createPublic(
        fromNewIp,
        key,
        'Public altered name',
      );

      expect(conflict.status).toBe(409);
      expect(await conflict.json()).toMatchObject({
        message: 'IDEMPOTENCY_CONFLICT',
      });
    },
  );

  testRedis(
    'frees the cooldown when a departure cannot be requested and replays the chosen replacement',
    async () => {
      const ip = testClientIp();
      const name = 'Public departure inquiry';
      const tourId = randomUUID();
      const departureId = randomUUID();
      const retreatSlug = 'test-departure-inquiry';
      const departureDate = '2099-01-01';
      const selection = {
        retreatSlug,
        departureSelection: {
          departureId,
          departureDate,
          locale: 'vi',
          adultCount: 2,
          childCount: 1,
          infantCount: 0,
        },
      };

      await postgres.query('INSERT INTO tours (id, slug) VALUES ($1, $2)', [
        tourId,
        retreatSlug,
      ]);
      await postgres.query(
        `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'vi', 1, '{}', '{}', CURRENT_TIMESTAMP)`,
        [tourId],
      );
      await postgres.query(
        `INSERT INTO departures (id, tour_id, departure_date, capacity, price_vnd, status)
       VALUES ($1, $2, $3, 20, 500000, 'open')`,
        [departureId, tourId, departureDate],
      );

      for (const counts of [
        { infantCount: undefined },
        { adultCount: 0, childCount: 0 },
      ]) {
        const invalid = await createPublic(
          ip,
          randomUUID(),
          name,
          {},
          {
            retreatSlug,
            departureSelection: { ...selection.departureSelection, ...counts },
          },
        );

        expect(invalid.status).toBe(400);
      }

      const unavailable = await createPublic(
        ip,
        randomUUID(),
        name,
        {},
        {
          retreatSlug,
          departureSelection: {
            ...selection.departureSelection,
            departureId: randomUUID(),
          },
        },
      );

      expect(unavailable.status).toBe(409);
      expect(await unavailable.json()).toMatchObject({
        message: 'DEPARTURE_UNAVAILABLE',
      });

      const key = randomUUID();

      await expect(
        createPublic(
          ip,
          key,
          name,
          { 'x-test-drop-response': 'true' },
          selection,
        ),
      ).rejects.toThrow();
      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [departureId],
      );

      const replay = await createPublic(ip, key, name, {}, selection);
      const list = await fetch(
        `${base}/inquiries?search=${encodeURIComponent(name)}`,
      );

      expect(replay.status).toBe(201);
      const result = (await replay.json()) as Pick<Inquiry, 'id'>;

      expect(await list.json()).toMatchObject({
        total: 1,
        items: [
          {
            id: result.id,
            retreatSlug,
            departureSelection: {
              departureId,
              departureDate,
              adultCount: 2,
              childCount: 1,
              infantCount: 0,
            },
          },
        ],
      });
      expect((await createPublic(ip, randomUUID(), name)).status).toBe(429);
    },
  );

  testRedis(
    'allows a different public inquiry immediately after the first transaction rolls back',
    async () => {
      const ip = testClientIp();
      const key = randomUUID();
      const name = 'Public rollback inquiry';

      await postgres.query(`
      CREATE FUNCTION fail_public_inquiry_result() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.key = '${key}' THEN
          RAISE EXCEPTION 'Forced rollback';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fail_public_inquiry_result AFTER INSERT ON create_idempotency
        FOR EACH ROW EXECUTE FUNCTION fail_public_inquiry_result();
    `);

      try {
        expect((await createPublic(ip, key, name)).status).toBe(500);
        const list = await fetch(
          `${base}/inquiries?search=${encodeURIComponent(name)}`,
        );

        expect(await list.json()).toMatchObject({ total: 0 });
      } finally {
        await postgres.query(
          'DROP TRIGGER fail_public_inquiry_result ON create_idempotency',
        );
      }

      expect((await createPublic(ip, randomUUID(), name)).status).toBe(201);
      const list = await fetch(
        `${base}/inquiries?search=${encodeURIComponent(name)}`,
      );

      expect(await list.json()).toMatchObject({ total: 1 });
    },
  );

  it('replays the committed result after response loss under the same authorized actor', async () => {
    const name = 'Lost response';
    const key = randomUUID();

    await expect(
      create(key, name, { 'x-test-drop-response': 'true' }),
    ).rejects.toThrow();

    const replay = await create(key, name);
    const list = await fetch(`${base}/inquiries?search=Lost%20response`);

    expect(replay.status).toBe(201);
    const original = (await replay.json()) as Inquiry;
    expect(await list.json()).toMatchObject({ total: 1, items: [original] });
    expect((await create(key, 'Different body')).status).toBe(409);
    expect(
      (await create(key, name, { 'x-test-read-only': 'true' })).status,
    ).toBe(403);

    const other = await create(key, name, { 'x-test-actor': 'staff-b' });

    expect(other.status).toBe(201);
    expect(((await other.json()) as Inquiry).id).not.toBe(original.id);
  });

  async function expectConcurrentCreate(
    name: string,
    send: (key: string, name: string) => Promise<Response>,
    retry = send,
  ) {
    const key = randomUUID();
    const gateId = randomInt(1, 2 ** 31);
    const gate = postgres.createQueryRunner();

    await gate.connect();
    await gate.query('SELECT pg_advisory_lock(791, $1)', [gateId]);
    await postgres.query(`
      CREATE FUNCTION pause_inquiry_create() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.name = '${name}' THEN
          PERFORM pg_advisory_xact_lock(791, ${gateId});
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER pause_inquiry_create BEFORE INSERT ON inquiries
        FOR EACH ROW EXECUTE FUNCTION pause_inquiry_create();
    `);
    const first = send(key, name);

    try {
      const limit = Date.now() + 2000;
      let waiting = false;

      while (!waiting && Date.now() < limit) {
        [{ waiting }] = await postgres.query(
          `SELECT EXISTS (SELECT 1 FROM pg_locks
             WHERE locktype = 'advisory' AND classid = 791 AND objid = $1
              AND objsubid = 2 AND NOT granted) AS waiting`,
          [gateId],
        );

        if (!waiting) {
          await setTimeout(10);
        }
      }

      expect(waiting).toBe(true);

      const pending = await retry(key, name);
      const conflict = await retry(key, `${name} changed`);

      expect(pending.status).toBe(409);
      expect(await pending.json()).toMatchObject({
        message: 'IDEMPOTENCY_IN_PROGRESS',
      });
      expect(conflict.status).toBe(409);
      expect(await conflict.json()).toMatchObject({
        message: 'IDEMPOTENCY_CONFLICT',
      });
    } finally {
      await gate.query('SELECT pg_advisory_unlock(791, $1)', [gateId]);
      await gate.release();
      await first;
      await postgres.query('DROP TRIGGER pause_inquiry_create ON inquiries');
      await postgres.query('DROP FUNCTION pause_inquiry_create()');
    }

    const created = await first;
    const replay = await retry(key, name);
    const list = await fetch(
      `${base}/inquiries?search=${encodeURIComponent(name)}`,
    );

    expect(created.status).toBe(201);
    expect(await replay.json()).toEqual(await created.json());
    expect(await list.json()).toMatchObject({ total: 1 });
  }

  it('reports a pending create and conflicts on changed content while the transaction owns the key', async () => {
    await expectConcurrentCreate('Concurrent inquiry', create);
  });

  testRedis(
    'reports a pending public inquiry and conflicts on changed content from another IP',
    async () => {
      const firstIp = testClientIp();
      const secondIp = testClientIp();

      await expectConcurrentCreate(
        'Concurrent public request',
        (key, name) => createPublic(firstIp, key, name),
        (key, name) => createPublic(secondIp, key, name),
      );

      expect(
        (await createPublic(secondIp, randomUUID(), 'Independent request'))
          .status,
      ).toBe(201);
    },
  );

  it('rolls back the inquiry when recording its result fails', async () => {
    const key = randomUUID();
    const name = 'Rolled back inquiry';

    await postgres.query(`
      CREATE FUNCTION fail_inquiry_result() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.response->>'name' = 'Rolled back inquiry' THEN
          RAISE EXCEPTION 'Forced rollback';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fail_inquiry_result AFTER INSERT ON create_idempotency
        FOR EACH ROW EXECUTE FUNCTION fail_inquiry_result();
    `);

    try {
      expect((await create(key, name)).status).toBe(500);
      const list = await fetch(
        `${base}/inquiries?search=Rolled%20back%20inquiry`,
      );

      expect(await list.json()).toMatchObject({ total: 0 });
    } finally {
      await postgres.query(
        'DROP TRIGGER fail_inquiry_result ON create_idempotency',
      );
    }

    expect((await create(key, name)).status).toBe(201);
    const list = await fetch(
      `${base}/inquiries?search=Rolled%20back%20inquiry`,
    );

    expect(await list.json()).toMatchObject({ total: 1 });
  });

  it('treats an expired key or a separate key as a new create', async () => {
    const key = randomUUID();
    const name = 'Expired inquiry key';
    const first = await create(key, name);

    expect(first.status).toBe(201);
    const initial = (await first.json()) as Inquiry;

    await postgres.query(
      "UPDATE create_idempotency SET expires_at = statement_timestamp() - interval '1 second' WHERE key = $1",
      [key],
    );

    const expired = await create(key, name);
    const separate = await create(randomUUID(), name);
    const list = await fetch(
      `${base}/inquiries?search=Expired%20inquiry%20key`,
    );

    expect(expired.status).toBe(201);
    expect(separate.status).toBe(201);
    expect(
      new Set([
        initial.id,
        ((await expired.json()) as Inquiry).id,
        ((await separate.json()) as Inquiry).id,
      ]).size,
    ).toBe(3);
    expect(await list.json()).toMatchObject({ total: 3 });
  });

  testAudit(
    'retries failed Kafka sends and clears acknowledged inquiry events',
    async () => {
      const history = new AuditHistoryFixture(mongoUri);
      const { id } = (await (
        await create(undefined, 'Private name')
      ).json()) as Inquiry;
      await patch(id, { note: 'sensitive note', status: 'closed' });

      @Module({})
      class DatabaseModule {}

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
        const publish = jest
          .spyOn(delivery.get(KafkaService), 'publish')
          .mockRejectedValue(new Error('Broker unavailable'));

        await delivery.init();
        await waitForKafka(
          async () =>
            (
              await postgres.query(
                "SELECT event_id FROM audit_outbox WHERE event->'target'->>'id'=$1 AND attempts>0",
                [id],
              )
            ).length === 2,
          15000,
        );
        expect(await history.events(id)).toHaveLength(0);
        expect(
          await (await fetch(base + '/inquiries/' + id)).json(),
        ).toMatchObject({
          status: 'closed',
        });

        publish.mockRestore();
        await waitForKafka(
          async () =>
            (
              await postgres.query(
                "SELECT event_id FROM audit_outbox WHERE event->'target'->>'id'=$1",
                [id],
              )
            ).length === 0,
          30000,
        );

        const events = await history.events(id);
        expect(events).toHaveLength(2);
        expect(JSON.stringify(events)).not.toMatch(
          /Private name|sensitive note|inquiry@example/,
        );
        const updated = events.find(
          (event) => event.action === 'inquiry.update',
        );
        expect(updated).toMatchObject({
          actor: { type: 'staff', userId: 'staff-a' },
          changes: {
            details: {
              fields: expect.arrayContaining([
                { name: 'status', before: 'new', after: 'closed' },
                { name: 'note' },
              ]),
            },
          },
        });
        expect(await history.events(updated?.processId ?? '')).toHaveLength(1);
      } finally {
        await delivery.close();
        await history.close();
      }
    },
    60000,
  );
});
