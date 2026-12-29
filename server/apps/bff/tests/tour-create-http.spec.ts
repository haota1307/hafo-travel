import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';

import {
  Module,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import { of } from 'rxjs';
import { DataSource } from 'typeorm';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  Destination,
  DestinationList,
  TourDetail,
  TourListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';

import { ToursController } from '@bff/booking/controllers/tours.controller';
import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import { DestinationsController } from '@bff/booking/controllers/destinations.controller';
import { DestinationController } from '@booking/catalog/controllers/destination.controller';
import { DestinationRepository } from '@booking/catalog/repositories/destination.repository';
import { DestinationService } from '@booking/catalog/services/destination.service';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { BookingClock } from '@booking/common/booking-clock';

import { bookingCreateMigrations } from '@booking/test/booking-migrations';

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
      controllers: [CatalogController, DestinationController],
      providers: [
        DestinationRepository,
        DestinationService,
        CatalogService,
        CatalogRepository,
        TourMediaService,
        BookingClock,
        { provide: DataSource, useValue: postgres },
        {
          provide: GRPC_SERVICES.MEDIA_SERVICE,
          useValue: {
            getService: () => ({
              getMediaById: () =>
                of({
                  url: 'https://example.org/image.jpg',
                  width: 800,
                  height: 600,
                }),
            }),
          },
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
      controllers: [
        ToursController,
        DestinationsController,
        PublicToursController,
      ],
      providers: [
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: {
            getService: () => ({
              getPublicWebsitePage: () => of({ page: { blocks: [] } }),
            }),
          },
        },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      const action = request.get('x-test-destination-action');

      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'tour-staff-a',
        permissions: [
          PERMISSION.UI_DASHBOARD_TOURS,
          PERMISSION.TOUR_GET_ALL,
          ...(action
            ? [
                'UI:dashboard/catalogs',
                'destination.get_all',
                'destination.' + action,
              ]
            : []),
          ...(request.get('x-test-read-only')
            ? []
            : [
                PERMISSION.TOUR_CREATE,
                PERMISSION.TOUR_UPDATE,
                ...(request.get('x-test-editor-only')
                  ? []
                  : [PERMISSION.TOUR_PUBLISH]),
                PERMISSION.TOUR_DELETE,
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
  }, 60_000);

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
  }, 60_000);

  const destination = {
    nameVi: 'Đà Lạt',
    nameEn: 'Da Lat',
    description: 'Cao nguyên',
    active: true,
  };

  function destinations(method: string, action = '', body?: object, id = '') {
    return fetch(`${base}/destinations${id ? '/' + id : ''}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-test-destination-action': action,
      },
      body: JSON.stringify(body),
    });
  }

  it('creates and reloads a bilingual destination for authorized staff', async () => {
    expect((await destinations('GET')).status).toBe(403);
    expect((await destinations('POST', 'view', destination)).status).toBe(403);
    const created = await destinations('POST', 'create', destination);

    expect(created.status).toBe(201);
    const saved = await created.json();

    expect(saved).toMatchObject({ ...destination, id: expect.any(String) });
    expect(await (await destinations('GET', 'view')).json()).toMatchObject({
      items: expect.arrayContaining([saved]),
    });
  });

  it('allows only the appropriate destination action and keeps the same id on edit', async () => {
    const input = {
      ...destination,
      nameVi: 'Huế',
      nameEn: 'Hue',
      mediaId: randomUUID(),
    };
    const created = await destinations('POST', 'create', input);
    const original = (await created.json()) as Destination;
    const id = original.id;
    const changed = { ...input, nameEn: 'Hue City', active: false };

    expect(original.image).toMatchObject({
      mediaId: input.mediaId,
      url: 'https://example.org/image.jpg',
    });
    expect((await destinations('PUT', 'create', changed, id)).status).toBe(403);
    expect((await destinations('DELETE', 'update', undefined, id)).status).toBe(
      403,
    );
    expect(
      (await destinations('PUT', 'update', { ...changed, nameEn: ' ' }, id))
        .status,
    ).toBe(400);
    const list = async () => {
      const response = await destinations('GET', 'view');

      return ((await response.json()) as DestinationList).items;
    };

    expect(await list()).toContainEqual(original);
    const updated = await destinations('PUT', 'update', changed, id);

    expect(updated.status).toBe(200);
    expect(await list()).toContainEqual({
      ...original,
      nameEn: 'Hue City',
      active: false,
    });
    expect((await destinations('DELETE', 'delete', undefined, id)).status).toBe(
      200,
    );
    expect(await list()).not.toContainEqual(expect.objectContaining({ id }));
  });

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

    expect(await eventsFor(saved.items[0].id)).toMatchObject([
      {
        action: 'tour.create',
        actor: { type: 'staff', userId: 'tour-staff-a' },
        target: { type: 'tour', code: expect.stringMatching(/^\d+$/) },
      },
    ]);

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

  async function createForAudit(title: string) {
    const response = await create(undefined, title);
    expect(response.status).toBe(201);

    const { tour, page } = (await response.json()) as TourDetail;

    if (!tour) {
      throw new Error('Missing created tour');
    }

    return { id: tour.id, page };
  }

  async function eventsFor(id: string) {
    const rows = await postgres.query<{ event: AuditEvent }[]>(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=$1 ORDER BY retry_at",
      [id],
    );

    return rows.map(({ event }) => event);
  }

  function change(
    path: string,
    body: object,
    method = 'PATCH',
    editorOnly = false,
  ) {
    return fetch(base + '/tours/' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-test-actor': 'editor-b',
        ...(editorOnly ? { 'x-test-editor-only': 'true' } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  it('keeps draft and published destination links independent until an authorized publication', async () => {
    const stops = await Promise.all(
      [
        ['Đà Nẵng', 'Da Nang'],
        ['Hội An', 'Hoi An'],
        ['Huế', 'Hue City'],
      ].map(async ([nameVi, nameEn]) => {
        const response = await destinations('POST', 'create', {
          ...destination,
          nameVi,
          nameEn,
        });

        return (await response.json()) as Destination;
      }),
    );
    const destinationIds = stops.map(({ id }) => id);
    const options = await fetch(base + '/tours/destinations');

    expect(options.status).toBe(200);
    expect(await options.json()).toMatchObject({
      items: expect.arrayContaining(
        stops.map(({ id, nameVi, nameEn }) =>
          expect.objectContaining({ id, nameVi, nameEn }),
        ),
      ),
    });
    const created = await change(
      '',
      {
        title: 'Central Vietnam',
        locationLabel: 'Miền Trung',
        durationDays: 3,
        destinationIds,
      },
      'POST',
    );

    expect(created.status).toBe(201);
    const tour = (await created.json()) as TourDetail;
    const id = tour.tour?.id;
    const reload = async () =>
      (await fetch(base + '/tours/' + id + '?locale=vi')).json();

    expect(await reload()).toMatchObject({ page: { destinationIds } });
    const page = {
      ...tour.page,
      images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
    };
    const publish = id + '/publish/vi';

    expect((await change(publish, { version: 1, page }, 'POST')).status).toBe(
      200,
    );
    const revision = { ...page, destinationIds: destinationIds.slice(1) };

    expect(
      (
        await change(id + '/drafts/vi', {
          version: 2,
          page: { ...page, destinationIds: [randomUUID()] },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await change(
          id + '/drafts/vi',
          { version: 2, page: revision },
          'PATCH',
          true,
        )
      ).status,
    ).toBe(200);
    expect(
      (await change(publish, { version: 3, page: revision }, 'POST', true))
        .status,
    ).toBe(403);
    const publicTour = async () =>
      (await fetch(base + '/public/tours/central-vietnam?locale=vi')).json();

    expect(await publicTour()).toMatchObject({ page: { destinationIds } });
    const remove = () =>
      destinations('DELETE', 'delete', undefined, destinationIds[0]);
    const blocked = await remove();

    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toMatchObject({
      message: 'DESTINATION_IN_USE',
    });
    expect(await reload()).toMatchObject({
      version: 3,
      page: {
        locationLabel: 'Miền Trung',
        destinationIds: revision.destinationIds,
      },
    });
    expect(
      (await change(publish, { version: 3, page: revision }, 'POST')).status,
    ).toBe(200);
    expect(await publicTour()).toMatchObject({
      page: { destinationIds: revision.destinationIds },
    });
    expect((await remove()).status).toBe(200);
    expect((await change('bulk-delete', { ids: [id] }, 'POST')).status).toBe(
      200,
    );
    expect(
      (await destinations('DELETE', 'delete', undefined, destinationIds[1]))
        .status,
    ).toBe(200);
  });

  it('links only unique legacy labels without replacing the editor text or changing the public path', async () => {
    for (const nameEn of ['Old Market', 'New Market']) {
      await destinations('POST', 'create', {
        ...destination,
        nameVi: 'Chợ',
        nameEn,
      });
    }

    const id = randomUUID();
    const [{ publicId }] = await postgres.query<{ publicId: number }[]>(
      'INSERT INTO tours(id,slug) VALUES ($1,\'old-route\') RETURNING public_id AS "publicId"',
      [id],
    );
    await postgres.query(
      `INSERT INTO tour_locales(tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1,'vi',7,$2,$3,now()), ($1,'en',4,$4,$5,now())`,
      [
        id,
        { title: 'Bản nháp', locationLabel: 'Hà Giang, Việt Nam' },
        { title: 'Đã đăng', locationLabel: 'Chợ' },
        { title: 'Draft', locationLabel: 'Unknown' },
        { title: 'Published', locationLabel: 'Ha Giang' },
      ],
    );
    const reload = async (locale: string) =>
      (await fetch(base + '/tours/' + id + '?locale=' + locale)).json();
    const created = await destinations('POST', 'create', {
      ...destination,
      nameVi: 'Hà Giang',
      nameEn: 'Ha Giang',
    });
    const stop = (await created.json()) as Destination;

    expect(await reload('vi')).toMatchObject({
      version: 7,
      publicPath: '/retreats/da-dang-' + publicId,
      page: {
        title: 'Bản nháp',
        locationLabel: 'Hà Giang, Việt Nam',
        destinationIds: [stop.id],
      },
    });
    expect(await reload('en')).toMatchObject({
      version: 4,
      publicPath: '/retreats/published-' + publicId,
      page: { title: 'Draft', locationLabel: 'Unknown', destinationIds: [] },
    });
    const published = async (locale: string) =>
      (
        await fetch(
          base + '/public/tours/by-id/' + publicId + '?locale=' + locale,
        )
      ).json();

    expect(await published('vi')).toMatchObject({
      page: { title: 'Đã đăng', locationLabel: 'Chợ', destinationIds: [] },
    });
    expect(await published('en')).toMatchObject({
      page: {
        title: 'Published',
        locationLabel: 'Ha Giang',
        destinationIds: [stop.id],
      },
    });
    expect(
      (await destinations('DELETE', 'delete', undefined, stop.id)).status,
    ).toBe(409);
  });

  it('records only changed drafts and publication with the editor and locale version', async () => {
    const { id, page: initial } = await createForAudit('Private title');
    const page = {
      ...initial,
      description: 'Sensitive draft',
      images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
    };
    const draft = (version: number) =>
      change(id + '/drafts/en', { version, page });

    expect((await draft(0)).status).toBe(200);
    expect((await draft(0)).status).toBe(409);

    page.description = 'Sensitive revision';
    expect((await draft(1)).status).toBe(200);

    const same = await draft(2);
    expect(same.status).toBe(200);

    const { version } = (await same.json()) as TourDetail;
    expect(
      (await change(id + '/publish/en', { version, page }, 'POST')).status,
    ).toBe(200);

    const events = await eventsFor(id);
    expect(JSON.stringify(events)).not.toMatch(/Private title|Sensitive/);
    expect(events.slice(1)).toMatchObject(
      ['tour.draft', 'tour.draft', 'tour.publish'].map((action, index) => ({
        action,
        actor: { type: 'staff', userId: 'editor-b' },
        changes: {
          details: {
            fields: [
              { name: 'locale', after: 'en' },
              {
                name: 'version',
                after: String(index === 2 ? version + 1 : index + 1),
              },
            ],
          },
        },
      })),
    );
  });

  it('audits tour age changes once and groups only newly deleted tours', async () => {
    const ids: string[] = [];

    for (const title of ['First', 'Second', 'Third']) {
      const { id } = await createForAudit(title);
      ids.push(id);
    }

    const [id, second, third] = ids;
    const ages = (childMinAge: number | null) =>
      change(id + '/guest-age-rules', {
        guestAgeRules:
          childMinAge === null ? null : { childMinAge, adultMinAge: 12 },
      });
    expect((await ages(13)).status).toBe(400);

    for (const age of [3, 3, 5, null]) {
      expect((await ages(age)).status).toBe(200);
    }

    const remove = (ids: string[]) => change('bulk-delete', { ids }, 'POST');
    expect(await (await remove([third])).json()).toEqual({ deleted: 1 });
    expect(await (await remove(ids)).json()).toEqual({ deleted: 2 });

    const events = await eventsFor(id);
    expect(events.map((event) => event.action)).toEqual([
      'tour.create',
      'tour.ageRules',
      'tour.ageRules',
      'tour.ageRules',
      'tour.delete',
    ]);
    expect(
      events.slice(1, 4).map((event) => event.changes?.details?.fields),
    ).toEqual([
      [
        { name: 'childMinAge', after: '3' },
        { name: 'adultMinAge', after: '12' },
      ],
      [{ name: 'childMinAge', before: '3', after: '5' }],
      [
        { name: 'childMinAge', before: '5' },
        { name: 'adultMinAge', before: '12' },
      ],
    ]);

    const deleted = events[4];
    expect(deleted.actor).toEqual({ type: 'staff', userId: 'editor-b' });
    expect((await eventsFor(second))[1].processId).toEqual(deleted.processId);

    const previous = await eventsFor(third);
    expect(previous).toHaveLength(2);
    expect(previous[1].processId).not.toEqual(deleted.processId);
  });

  testAudit(
    'finds the tour history by public code through the dashboard API',
    async () => {
      const history = new AuditHistoryFixture(mongoUri);
      await postgres.query(
        'ALTER TABLE tours ALTER COLUMN public_id RESTART WITH 123456789',
      );
      const { id, page } = await createForAudit('Private name');
      const response = await change(id + '/drafts/vi', {
        version: 1,
        page: { ...page, description: 'Secret revision' },
      });
      expect(response.status).toBe(200);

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
          async () => (await history.events('123456789')).length === 2,
          30000,
        );

        const events = await history.events('123456789');
        expect(events.map((event) => event.action).sort()).toEqual([
          'tour.create',
          'tour.draft',
        ]);
        expect(JSON.stringify(events)).not.toMatch(
          /Private name|Secret revision/,
        );
      } finally {
        await delivery.close();
        await history.close();
      }
    },
    60000,
  );
});
